import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";

import { FindNearbyDrivers } from "./find-nearby-drivers.ts";
import { H3 } from "../../domain/services/geo-indexer.ts";

const MAX_LOCATION_AGE_MS = 30_000;
const MAX_RADIUS_METERS = 50_000;

const cellsSpy = mock.method(H3, "cellsWithinRadius", () => ["cell-a", "cell-b"]);

function createFixture() {
    const now = Date.now();

    const locations = [
        { driverId: "driver-1", coordinates: { latitude: 43.6540, longitude: -79.3832 },
        heading: 90, speed: 10, cell: "cell-a", timestamp: now - 1_000 },
        { driverId: "driver-2", coordinates: { latitude: 43.6600, longitude: -79.3832 },
        heading: null, speed: null, cell: "cell-b", timestamp: now - 2_000 },
        // Stale
        { driverId: "driver-3", coordinates: { latitude: 43.6550, longitude: -79.3832 },
        heading: null, speed: null, cell: "cell-a", timestamp: now - MAX_LOCATION_AGE_MS - 1 },
        // Fresh and in radius
        { driverId: "driver-4", coordinates: { latitude: 43.6560, longitude: -79.3832 },
        heading: null, speed: null, cell: "cell-a", timestamp: now - 1_000 },
        // Fresh, but outside the radius
        { driverId: "driver-5", coordinates: { latitude: 43.7500, longitude: -79.3832 },
        heading: null, speed: null, cell: "cell-b", timestamp: now - 1_000 },
    ];

    const locationRepository = {
        getDriversInCells: mock.fn(
            async (_cells: string[]) => [
                "driver-1",
                "driver-2",
                "driver-3",
                "driver-4",
                "driver-5",
                "driver-1", // Duplicate candidate.
            ],
        ),

        getMany: mock.fn(
            async (_ids: string[]) => locations,
        ),
    };

    const availabilityRepository = {
        findAvailableDriverIds: mock.fn(
            async (_ids: string[]) =>
                new Set([
                    "driver-1",
                    "driver-2",
                    "driver-3",
                    "driver-5",
                ]),
        ),
    };

    const service = new FindNearbyDrivers({
        locationRepo: locationRepository as any
    });

    return {
        service,
        locationRepository,
        availabilityRepository,
        locations,
        now,
    };
}

describe("NearbyDriversFinder", () => {
    afterEach(() => {
        cellsSpy.mock.restore();
    })

    it("returns only fresh, available drivers within the requested radius", async () => {
        const {
            service,
            locationRepository
        } = createFixture();

        const result = await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
            limit: 20,
        });

        assert.equal(result.total, 3);

        assert.deepEqual(
            result.drivers.map((d: any) => d.driverId),
            ["driver-1", "driver-4", "driver-2"], // ordered by distance
        );

        assert.ok(
            result.drivers[0]!.distanceMeters <
                result.drivers[1]!.distanceMeters,
        );

        assert.equal(
            locationRepository.getDriversInCells.mock.callCount(),
            1,
        );

        assert.equal(
            locationRepository.getMany.mock.callCount(),
            1,
        );
    });

    it("uses H3 to retrieve cells covering the requested radius", async () => {
        const { service } = createFixture();

        await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
        });

        assert.deepEqual(
            cellsSpy.mock.calls[0]!.arguments,
            [43.6532, -79.3832, 5_000],
        );
    });

    it("removes duplicate driver IDs returned by H3 cell lookup", async () => {
        const { service, locationRepository } = createFixture();

        await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
        });

        const candidateIds = locationRepository.getMany.mock.calls[0]!.arguments[0] as string[];
        assert.equal(candidateIds.length, 5);
        assert.equal(new Set(candidateIds).size, 5);
    });

    it("sorts drivers by ascending distance", async () => {
        const { service } = createFixture();

        const result = await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
        });

        for (let i = 1; i < result.drivers.length; i++) {
            assert.ok(
                result.drivers[i - 1]!.distanceMeters <=
                    result.drivers[i]!.distanceMeters,
            );
        }
    });

    it("applies the result limit without changing the total match count", async () => {
        const { service } = createFixture();

        const result = await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
            limit: 1,
        });

        assert.equal(result.drivers.length, 1);
        assert.equal(result.total, 3);
    });

    it("returns an empty result when no candidate drivers exist", async () => {
        const { service, locationRepository } = createFixture();

        locationRepository.getDriversInCells = mock.fn(
            async () => [],
        ) as any;

        const result = await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
        });

        assert.deepEqual(result, {
            drivers: [],
            total: 0,
        });
    });

    it("does not retrieve locations when no candidate IDs exist", async () => {
        const { service, locationRepository } = createFixture();

        locationRepository.getDriversInCells = mock.fn(
            async () => [],
        ) as any;

        await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
        });

        assert.equal(
            locationRepository.getMany.mock.callCount(),
            0,
        );
    });

    it("rejects a negative search radius", async () => {
        const { service } = createFixture();

        await assert.rejects(
            service.execute({
                latitude: 43.6532,
                longitude: -79.3832,
                radiusMeters: -1,
            }),
            RangeError,
        );
    });

    it("rejects a zero search radius", async () => {
        const { service } = createFixture();

        await assert.rejects(
            service.execute({
                latitude: 43.6532,
                longitude: -79.3832,
                radiusMeters: 0,
            }),
            RangeError,
        );
    });

    it("rejects a search radius above the maximum", async () => {
        const { service } = createFixture();

        await assert.rejects(
            service.execute({
                latitude: 43.6532,
                longitude: -79.3832,
                radiusMeters: MAX_RADIUS_METERS + 1,
            }),
            RangeError,
        );
    });

    it("rejects an invalid result limit", async () => {
        const { service } = createFixture();

        await assert.rejects(
            service.execute({
                latitude: 43.6532,
                longitude: -79.3832,
                radiusMeters: 5_000,
                limit: -1,
            }),
            RangeError,
        );
    });

    it("rejects an invalid coordinate", async () => {
        const { service } = createFixture();

        await assert.rejects(
            service.execute({
                latitude: 100,
                longitude: -79.3832,
                radiusMeters: 5_000,
            }),
        );
    });

    it("filters missing location records", async () => {
        const { service, locationRepository } = createFixture();

        locationRepository.getMany = mock.fn(
            async () => [
                null,
                {
                    driverId: "driver-1",
                    coordinates: {
                        latitude: 43.6540,
                        longitude: -79.3832,
                    },
                    heading: 90,
                    speed: 10,
                    cell: "cell-a",
                    timestamp: Date.now() - 1_000,
                },
            ],
        ) as any;

        const result = await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
        });

        assert.deepEqual(
            result.drivers.map((driver: any) => driver.driverId),
            ["driver-1"],
        );
    });
});
