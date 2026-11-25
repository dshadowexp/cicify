import type { RedisClientType } from "redis";
import type { RealtimePublisher } from "@common/realtime/realtime-publisher.ts";
import { LocationIngestion } from "./application/location-ingestion.ts";
import { RedisLocationRepository } from "./repository/redis-location.repository.ts";
import { RedisActiveDeliveryLookup } from "./repository/redis-active-delivery-lookup.ts";
import { NearbyDriversSearch } from "./application/nearby-drivers-search.ts";
import { StaleLocationWorker } from "./workers/stale-location.worker.ts";

interface LocationModuleDeps {
    redis: RedisClientType;
    publisher: RealtimePublisher;
}

export function createLocationModule(deps: LocationModuleDeps) {
    const locationRepo = new RedisLocationRepository(deps.redis);

    const activeLookup = new RedisActiveDeliveryLookup(deps.redis);

    const ingestor = new LocationIngestion({
        locationRepo,
        activeLookup,
        publisher: deps.publisher,
        options: {
            flushIntervalMs: 100,
            maxBatchSize: 500
        }
    });

    const nearby = new NearbyDriversSearch({ 
        locationRepo 
    });

    const staleWorker = new StaleLocationWorker({
        locationRepo,
        options: {
            intervalMs: 15_000,
            staleAfterMs: 30_000,
            batchSize: 500
        }
    })

    return {
        application: {
            ingestor,
            nearby,
        },
        workers: {
            staleWorker
        }
    }
}