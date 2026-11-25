import type { RedisClientType } from "redis";
import type { GatewayMessage, SubscriptionTopic } from "../domain/gateway-connection.ts";

// publisher.ts
export class RealtimePublisher {
    private redisPub: RedisClientType

    constructor(redisPub: RedisClientType) {
        this.redisPub = redisPub;
    }

    toUser(userId: string, msg: GatewayMessage) {
        return this.redisPub.publish(`rt:user:${userId}`, JSON.stringify(msg)); // resolves to subscriber count
    }

    toTopic(topic: SubscriptionTopic, msg: GatewayMessage) {
        return this.redisPub.publish(`rt:${topic}`, JSON.stringify(msg));
    }
}