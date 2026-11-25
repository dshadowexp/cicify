import type { Postgres } from "@infra/database/postgres/client.ts";
import type { RedisClientType } from "redis";

export function createDispatchModule(redis: RedisClientType, database: Postgres) {
    return {
        application: {
            commands: {

            }
        },
        workers: {
            
        }
    }
}