import type { RedisClientType } from "redis";
import type { DriverSession } from "../../../common/domain/driver-session.ts";

export async function createDriverSession(redis: RedisClientType, driverUserId: string): Promise<DriverSession> {
    const cell = null;
    return {
        driverId: driverUserId,
        cell,
        lastTs: 0,
        lastAcceptedAt: 0,
        sampleAt: 0,
        sampleLat: 0,
        sampleLng: 0,
        lastSequence: 0
    };
}