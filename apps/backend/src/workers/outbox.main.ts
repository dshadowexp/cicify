import { createOutboxWorker } from "@infra/database/outbox/create-outbox-worker.ts";
import { Postgres } from "@infra/database/postgres/client.ts";
import { createRedisClient } from "@infra/redis/client.ts";

const database = new Postgres(
    process.env.DATABASE_URL!,
);

const redis = createRedisClient();

const controller = new AbortController();

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;

    shuttingDown = true;

    console.log(`Received ${signal}; shutting down outbox worker`);

    controller.abort();
}

process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
});

process.once("SIGINT", () => {
    void shutdown("SIGINT");
});

async function main(): Promise<void> {
    await redis.connect();

    const worker = createOutboxWorker(database, redis);

    try {
        await worker.run(controller.signal);
    } finally {
        await Promise.allSettled([
            redis.quit(),
            database.close(),
        ]);
    }
}

main().catch((error) => {
    console.error("Outbox worker failed", error);
    process.exitCode = 1;
});