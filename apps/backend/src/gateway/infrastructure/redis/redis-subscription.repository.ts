import type { RedisClientType } from "redis";

export class RedisSubscriptionRepository {
    private readonly redis: RedisClientType;

    constructor(redis: RedisClientType) {
        this.redis = redis;
    }

    async addGateway(topic: string, gatewayId: string): Promise<void> {
        await this.redis.sAdd(`${topic}:gateways`, gatewayId);
    }

    async removeGateway(topic: string, gatewayId: string): Promise<void> {
        await this.redis.sRem(`${topic}:gateways`, gatewayId);
    }

    async findGateways(topic: string): Promise<string[]> {
        return this.redis.sMembers(`${topic}:gateways`);
    }
}