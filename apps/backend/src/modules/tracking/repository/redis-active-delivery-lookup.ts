import type { RedisClientType } from "redis";
import type { ActiveDelivery, ActiveDeliveryLookup } from "../application/ports/active-delivery-lookup.ts";

export class RedisActiveDeliveryLookup implements ActiveDeliveryLookup {
    private readonly redis: RedisClientType;

    constructor(redis: RedisClientType) {
        this.redis = redis;
    }

    async findByDriverId(driverId: string): Promise<ActiveDelivery | null> {
        const result = await this.redis.get(`driver:${driverId}:active-delivery`);

        if (!result) 
            return null;

        return JSON.parse(result) as ActiveDelivery;
    }

    async findByDriverIds(driverIds: string[]): Promise<Map<string, ActiveDelivery>> {
        if (driverIds.length === 0) {
            return new Map();
        }

        const keys = driverIds.map((id) => `driver:${id}:active-delivery`);

        const results = await this.redis.mGet(keys);

        const assignments = new Map<string, ActiveDelivery>();

        results.forEach((result, index) => {
            if (!result) 
                return;

            const assignment = JSON.parse(result) as ActiveDelivery;

            assignments.set(driverIds[index]!, assignment);
        });

        return assignments;
    }
}