import { WebSocket } from "ws";
import type { Principal } from "@cicify/shared-types";
import type {
  GatewayConnection,
  GatewaySocket,
  SubscriptionTopic,
} from "../domain/gateway-connection.ts";
import type { RedisClientType } from "redis";
import type { DriverSession } from "@modules/tracking/index.ts";
import { MAX_BUFFERED, RATE_LIMIT } from "../constants.ts";

export class ConnectionManager {
    private readonly connections = new Map<string, GatewayConnection>();
    private readonly userConnections = new Map<string, Set<string>>();
    private readonly topicConnections = new Map<SubscriptionTopic, Set<string>>();

    private readonly redisSub: RedisClientType;
    
    constructor(redis: RedisClientType) {
        this.redisSub = redis;
    }

    add(id: string, gatewayId: string, principal: Principal, socket: GatewaySocket, driver?: DriverSession): GatewayConnection {
        const connection: GatewayConnection = {
            id,
            gatewayId,
            socket,
            principal,
            subscriptions: new Set(),
            connectedAt: Date.now(),
            isAlive: true,
            rlCount: 0,
            rlResetAt: Date.now() + RATE_LIMIT.windowMs,
            driver
        };

        this.connections.set(id, connection);

        let userConnectionIds = this.userConnections.get(principal.userId);

        if (!userConnectionIds) {
            userConnectionIds = new Set();
            this.userConnections.set(principal.userId, userConnectionIds);
        }

        userConnectionIds.add(id);

        return connection;
    }

    get(id: string): GatewayConnection | undefined {
        return this.connections.get(id);
    }

    getByUser(userId: string): GatewayConnection[] {
        const ids = this.userConnections.get(userId);

        if (!ids) return [];

        return [...ids]
            .map((id) => this.connections.get(id))
            .filter(
                (connection): connection is GatewayConnection =>
                connection !== undefined,
            );
    }

    getByTopic(topic: SubscriptionTopic): GatewayConnection[] {
        const ids = this.topicConnections.get(topic);

        if (!ids) return [];

        return [...ids]
            .map((id) => this.connections.get(id))
            .filter(
                (connection): connection is GatewayConnection =>
                connection !== undefined,
            );
    }

    remove(connectionId: string): {
        userId: string;
        lastSubscriptions: SubscriptionTopic[];
    } | null {
        const connection = this.connections.get(connectionId);

        if (!connection) return null;

        this.connections.delete(connectionId);

        const userIds = this.userConnections.get(connection.principal.userId);

        userIds?.delete(connectionId);

        if (userIds?.size === 0) {
            this.userConnections.delete(connection.principal.userId);
        }

        const lastSubscriptions: SubscriptionTopic[] = [];

        for (const topic of connection.subscriptions) {
            const ids = this.topicConnections.get(topic);

            ids?.delete(connectionId);

            if (ids?.size === 0) {
                this.topicConnections.delete(topic);
                lastSubscriptions.push(topic);
            }
        }

        connection.subscriptions.clear();

        return {
            userId: connection.principal.userId,
            lastSubscriptions,
        };
    }

    async subscribe(connectionId: string, topic: SubscriptionTopic): Promise<boolean> {
        const connection = this.connections.get(connectionId);

        if (!connection || connection.subscriptions.has(topic)) 
            return false;

        let ids = this.topicConnections.get(topic);
        const isNewTopic = !ids;

        if (isNewTopic) {
            // subscribe in Redis BEFORE mutating local state, so failures leave nothing behind
            await this.redisSub.subscribe(this.toChannel(topic), this.fanout); // throws on failure
            ids = new Set();
            this.topicConnections.set(topic, ids);
        }

        ids!.add(connectionId);
        connection.subscriptions.add(topic);
        return isNewTopic;
    }

    async unsubscribe(connectionId: string, topic: SubscriptionTopic): Promise<boolean> {
        const connection = this.connections.get(connectionId);

        if (!connection || !connection.subscriptions.delete(topic)) 
            return false;

        const connectionIds = this.topicConnections.get(topic);
        if (!connectionIds) 
            return false;

        connectionIds.delete(connectionId);

        if (connectionIds.size === 0) {
            this.topicConnections.delete(topic);
            await this.redisSub.unsubscribe(topic).catch(() => {});
            return true;
        }

        return false;
    }

    async releaseTopic(topic: SubscriptionTopic): Promise<void> {
        // call only when topicConnections no longer has this topic
        if (this.topicConnections.has(topic)) return;
        await this.redisSub.unsubscribe(this.toChannel(topic), this.fanout).catch(() => {});
    }

    send(connectionId: string, message: unknown): boolean {
        const connection = this.connections.get(connectionId);

        if (!connection || connection.socket.readyState !== 1) {
            return false;
        }

        connection.socket.send(JSON.stringify(message));

        return true;
    }

    get connectionCount(): number {
        return this.connections.size;
    }

    all(): IterableIterator<GatewayConnection> { return this.connections.values(); }

    private fanout = (channel: string, payload: string): void => {
        const topic = this.fromChannel(channel);
        const ids = this.topicConnections.get(topic);
        if (!ids) return;

        for (const id of ids) {
            const conn = this.connections.get(id);
            if (!conn) continue;

            const { socket } = conn;
            if (socket.readyState !== WebSocket.OPEN) 
                continue;

            if (socket.bufferedAmount > MAX_BUFFERED) {
                socket.close(1013, "slow consumer"); // client reconnects and resyncs via REST
                continue;
            }

            try {
                socket.send(payload); // already serialized by publisher, no re-encode
            } catch (err) {
                console.error("fanout send failed", { id, err });
                socket.terminate();
            }
        }
    };

    private toChannel = (topic: SubscriptionTopic) => `rt:${topic}`;

    private fromChannel = (channel: string) => channel.slice(3) as SubscriptionTopic;
}