
import type { RedisClientType } from "redis";


import { OutboxEventDispatcher } from "./outbox-event-dispatcher.js";
import { OutboxWorker } from "./outbox-worker.ts";
import { PgOutboxRepository } from "./outbox-repository.ts";
import type { Postgres } from "@infra/database/postgres/client.ts";

export function createOutboxWorker(
    database: Postgres,
    redis: RedisClientType,
) {
    const repository = new PgOutboxRepository(database);
    const dispatcher = new OutboxEventDispatcher();

    // const projector = new RedisActiveDeliveryProjector(redis);

    // registerDeliveryHandlers(dispatcher, projector);

    return new OutboxWorker(repository, dispatcher);
}