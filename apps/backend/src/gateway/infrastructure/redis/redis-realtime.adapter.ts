import type { RedisClientType } from "redis";

import {
  RedisSubscriptionRepository,
} from "./redis-subscription.repository.js";
import type { RealtimePublisher } from "@common/domain/publisher.ts";

interface RoutedMessage {
    topic: string;
    message: unknown;
}

export class RedisRealtimeAdapter implements RealtimePublisher {
    private readonly redis: RedisClientType;
    private readonly subscriptions: RedisSubscriptionRepository;

    constructor(redis: RedisClientType, subscriptions: RedisSubscriptionRepository) {
        this.redis = redis;
        this.subscriptions = subscriptions;
    }

    // async publishToOrder(orderId: string, message: unknown): Promise<void> {
    //     await this.publish(`order:${orderId}`, message);
    // }

    // async publishToDelivery(
    //     deliveryId: string,
    //     message: unknown,
    // ): Promise<void> {
    //     await this.publish(`delivery:${deliveryId}`, message);
    // }

    // async publishToUser(
    //     userId: string,
    //     message: unknown,
    // ): Promise<void> {
    //     await this.publish(`user:${userId}`, message);
    // }

    async publish(
        topic: string,
        message: unknown,
    ): Promise<void> {
        const gateways = await this.subscriptions.findGateways(topic);

        if (gateways.length === 0) return;

        const payload: RoutedMessage = {
            topic,
            message,
        };

        await Promise.all(
            gateways.map((gatewayId) =>
                this.redis.publish(
                    `gateway:${gatewayId}:events`,
                    JSON.stringify(payload),
                ),
            ),
        );
    }
}