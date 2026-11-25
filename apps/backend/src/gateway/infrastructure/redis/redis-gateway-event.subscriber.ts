import type { RedisClientType } from "redis";
import type { ConnectionManager } from "../../application/connection-manager.js";
import type { SubscriptionTopic } from "../../domain/gateway-connection.js";

interface RoutedMessage {
  topic: string;
  message: unknown;
}

export class RedisGatewayEventSubscriber {
    private readonly subscriber: RedisClientType;
    private readonly connections: ConnectionManager;
    private readonly gatewayId: string;

    constructor(subscriber: RedisClientType, connections: ConnectionManager, gatewayId: string) {
        this.subscriber = subscriber;
        this.connections = connections;
        this.gatewayId = gatewayId;
    }

    async start(): Promise<void> {
        const channel = `gateway:${this.gatewayId}:events`;

        await this.subscriber.subscribe(
            channel,
            (rawMessage) => {
                this.handleMessage(rawMessage);
            },
        );
    }

    async stop(): Promise<void> {
        const channel = `gateway:${this.gatewayId}:events`;

        await this.subscriber.unsubscribe(channel);
    }

    private handleMessage(rawMessage: string): void {
        let event: RoutedMessage;

        try {
            event = JSON.parse(rawMessage) as RoutedMessage;
        } catch {
            return;
        }

        if (
            typeof event.topic !== "string" ||
            !(
                event.topic.startsWith("order:") ||
                event.topic.startsWith("delivery:") ||
                event.topic.startsWith("user:")
            )
        ) {
            return;
        }

        this.connections.broadcast(event.topic as SubscriptionTopic, event.message);
    }
}