
import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import { LocationIngestion } from "./location-ingestion.ts";

function createSession(driverId: string, lastSequence = 0) {
    return {
        driverId,
        lastSequence,
    } as any;
}

function createLocation(
    sequence: number,
    overrides: Record<string, unknown> = {},
) {
    return {
        latitude: 43.6532,
        longitude: -79.3832,
        heading: 90,
        speed: 10,
        accuracy: 5,
        sequence,
        timestamp: Date.now(),
        ...overrides,
    } as any;
}

function createFixture(options?: {
    maxBatchSize?: number;
    updateMany?: (locations: any[]) => Promise<Set<string>>;
    assignments?: Map<string, any>;
}) {
    const persistedBatches: any[][] = [];
    const publications: any[] = [];
    const lookupCalls: string[][] = [];

    const locationRepo = {
        updateMany: mock.fn(async (locations: any[]) => {
            persistedBatches.push(locations);

            if (options?.updateMany) {
                return options.updateMany(locations);
            }

            return new Set(locations.map((location) => location.driverId));
        }),
    };

    const activeLookup = {
        findByDriverIds: mock.fn(async (driverIds: string[]) => {
            lookupCalls.push(driverIds);

            return options?.assignments ?? new Map([
                [
                    "driver-1",
                    {
                        deliveryId: "delivery-1",
                        assignmentVersion: 3,
                    },
                ],
                [
                    "driver-2",
                    {
                        deliveryId: "delivery-2",
                        assignmentVersion: 1,
                    },
                ],
            ]);
        }),
    };

    const publisher = {
        toTopic: mock.fn(async (topic: string, message: any) => {
            publications.push({ topic, message });
        }),
    };

    const ingestion = new LocationIngestion({
        locationRepo: locationRepo as any,
        activeLookup: activeLookup as any,
        publisher: publisher as any,
        options: {
            flushIntervalMs: 60_000,
            maxBatchSize: options?.maxBatchSize ?? 500,
        },
    });

    return {
        ingestion,
        locationRepo,
        activeLookup,
        publisher,
        persistedBatches,
        publications,
        lookupCalls,
    };
}

describe("LocationIngestion", () => {
    it("persists and publishes the latest location per driver", async () => {
        const {
            ingestion,
            persistedBatches,
            publications,
        } = createFixture();

        const session = createSession("driver-1");

        ingestion.ingest(
            session,
            createLocation(1, {
                latitude: 43.6500,
            }),
            Date.now(),
        );

        ingestion.ingest(
            session,
            createLocation(2, {
                latitude: 43.6600,
            }),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(persistedBatches.length, 1);
        assert.equal(persistedBatches[0]!.length, 1);

        assert.equal(
            persistedBatches[0]![0]!.sequence,
            2,
        );

        assert.equal(
            persistedBatches[0]![0]!.coordinates.latitude,
            43.6600,
        );

        assert.equal(publications.length, 1);
        assert.equal(session.lastSequence, 2);
    });

    it("rejects duplicate and out-of-order sequence numbers", async () => {
        const {
            ingestion,
            persistedBatches,
        } = createFixture();

        const session = createSession("driver-1", 5);

        ingestion.ingest(
            session,
            createLocation(5),
            Date.now(),
        );

        ingestion.ingest(
            session,
            createLocation(4),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(persistedBatches.length, 0);
    });

    it("rejects stale GPS timestamps", async () => {
        const {
            ingestion,
            persistedBatches,
        } = createFixture();

        const session = createSession("driver-1");

        ingestion.ingest(
            session,
            createLocation(1, {
                timestamp: Date.now() - 31_000,
            }),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(persistedBatches.length, 0);
        assert.equal(session.lastSequence, 0);
    });

    it("rejects GPS timestamps too far in the future", async () => {
        const {
            ingestion,
            persistedBatches,
        } = createFixture();

        const session = createSession("driver-1");

        ingestion.ingest(
            session,
            createLocation(1, {
                timestamp: Date.now() + 6_000,
            }),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(persistedBatches.length, 0);
        assert.equal(session.lastSequence, 0);
    });

    it("persists multiple drivers in one batch", async () => {
        const {
            ingestion,
            persistedBatches,
            publications,
        } = createFixture();

        ingestion.ingest(
            createSession("driver-1"),
            createLocation(1),
            Date.now(),
        );

        ingestion.ingest(
            createSession("driver-2"),
            createLocation(1),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(persistedBatches.length, 1);
        assert.equal(persistedBatches[0]!.length, 2);
        assert.equal(publications.length, 2);
    });

    it("respects maxBatchSize", async () => {
        const {
            ingestion,
            persistedBatches,
        } = createFixture({
            maxBatchSize: 1,
        });

        ingestion.ingest(
            createSession("driver-1"),
            createLocation(1),
            Date.now(),
        );

        ingestion.ingest(
            createSession("driver-2"),
            createLocation(1),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(persistedBatches.length, 2);

        assert.equal(persistedBatches[0]!.length, 1);
        assert.equal(persistedBatches[1]!.length, 1);
    });

    it("only looks up assignments for locations accepted by Redis", async () => {
        const {
            ingestion,
            lookupCalls,
            publications,
        } = createFixture({
            updateMany: async () => new Set(["driver-1"]),
        });

        ingestion.ingest(
            createSession("driver-1"),
            createLocation(1),
            Date.now(),
        );

        ingestion.ingest(
            createSession("driver-2"),
            createLocation(1),
            Date.now(),
        );

        await ingestion.stop();

        assert.deepEqual(
            lookupCalls[0],
            ["driver-1"],
        );

        assert.equal(publications.length, 1);
        assert.equal(
            publications[0]!.message.payload.driverId,
            "driver-1",
        );
    });

    it("does not publish locations without an active delivery", async () => {
        const {
            ingestion,
            publications,
        } = createFixture({
            assignments: new Map(),
        });

        ingestion.ingest(
            createSession("driver-1"),
            createLocation(1),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(publications.length, 0);
    });

    it("publishes locations with their assignment version", async () => {
        const {
            ingestion,
            publications,
        } = createFixture();

        ingestion.ingest(
            createSession("driver-1"),
            createLocation(1),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(publications.length, 1);

        assert.equal(
            publications[0]!.topic,
            "delivery:delivery-1",
        );

        assert.equal(
            publications[0]!.message.type,
            "delivery.location",
        );

        assert.equal(
            publications[0]!.message.payload.assignmentVersion,
            3,
        );
    });

    it("publishes the server receive timestamp", async () => {
        const {
            ingestion,
            publications,
        } = createFixture();

        const receivedAt = Date.now();

        ingestion.ingest(
            createSession("driver-1"),
            createLocation(1),
            receivedAt,
        );

        await ingestion.stop();

        assert.equal(
            publications[0]!.message.timestamp,
            receivedAt,
        );
    });

    it("restores a batch when persistence fails", async () => {
        let attempts = 0;

        const {
            ingestion,
            persistedBatches,
            publications,
        } = createFixture({
            updateMany: async (locations) => {
                attempts++;

                if (attempts === 1) {
                    throw new Error("Redis unavailable");
                }

                return new Set(
                    locations.map((location) => location.driverId),
                );
            },
        });

        ingestion.ingest(
            createSession("driver-1"),
            createLocation(1),
            Date.now(),
        );

        await assert.rejects(
            ingestion.stop(),
            /Redis unavailable/,
        );

        // The failed batch should remain available for retry.
        assert.equal(persistedBatches.length, 1);
        assert.equal(publications.length, 0);

        // A subsequent flush retries the restored location.
        await ingestion.stop();

        assert.equal(attempts, 2);
        assert.equal(persistedBatches.length, 2);
        assert.equal(publications.length, 1);
    });

    it("does not overwrite a newer buffered location when restoring a failed batch", async () => {
        let attempts = 0;

        const {
            ingestion,
            persistedBatches,
            publications,
        } = createFixture({
            updateMany: async (locations) => {
                attempts++;

                if (attempts === 1) {
                    // A newer update arrives while persistence is in flight.
                    ingestion.ingest(
                        session,
                        createLocation(2, {
                            latitude: 43.6600,
                        }),
                        Date.now(),
                    );

                    throw new Error("Redis unavailable");
                }

                return new Set(
                    locations.map((location) => location.driverId),
                );
            },
        });

        const session = createSession("driver-1");

        ingestion.ingest(
            session,
            createLocation(1, {
                latitude: 43.6500,
            }),
            Date.now(),
        );

        await assert.rejects(ingestion.stop());

        await ingestion.stop();

        assert.equal(persistedBatches.length, 2);

        // The second attempt must persist sequence 2, not sequence 1.
        assert.equal(
            persistedBatches[1]![0]!.sequence,
            2,
        );

        assert.equal(
            persistedBatches[1]![0]!.coordinates.latitude,
            43.6600,
        );

        assert.equal(publications.length, 1);
    });

    it("does not perform persistence when the buffer is empty", async () => {
        const {
            ingestion,
            locationRepo,
            activeLookup,
            publisher,
        } = createFixture();

        await ingestion.stop();

        assert.equal(locationRepo.updateMany.mock.callCount(), 0);
        assert.equal(activeLookup.findByDriverIds.mock.callCount(), 0);
        assert.equal(publisher.toTopic.mock.callCount(), 0);
    });

    it("does not start multiple flush intervals", async () => {
        const {
            ingestion,
            persistedBatches,
        } = createFixture();

        ingestion.start();
        ingestion.start();

        ingestion.ingest(
            createSession("driver-1"),
            createLocation(1),
            Date.now(),
        );

        await ingestion.stop();

        assert.equal(persistedBatches.length, 1);
    });

    it("can be stopped repeatedly without errors", async () => {
        const { ingestion } = createFixture();

        await ingestion.stop();
        await ingestion.stop();

        assert.ok(true);
    });
});
