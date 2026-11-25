import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import { NearbyDriversSearch } from "./nearby-drivers-search.ts";

const MAX_LOCATION_AGE_MS = 30_000;
const MAX_RADIUS_METERS = 50_000;

function createFixture() {
    const now = Date.now();

    const h3 = {
        cellsWithinRadius: mock.fn(
            (_lat: number, _lng: number, _radius: number) => [
                "cell-a",
                "cell-b",
            ],
        ),
    };

    const locations = [
        {
            driverId: "driver-1",
            latitude: 43.6540,
            longitude: -79.3832,
            heading: 90,
            speed: 10,
            cell: "cell-a",
            updatedAt: now - 1_000,
        },
        {
            driverId: "driver-2",
            latitude: 43.6600,
            longitude: -79.3832,
            heading: null,
            speed: null,
            cell: "cell-b",
            updatedAt: now - 2_000,
        },
        {
            // Stale, even though the driver is available.
            driverId: "driver-3",
            latitude: 43.6550,
            longitude: -79.3832,
            heading: null,
            speed: null,
            cell: "cell-a",
            updatedAt: now - MAX_LOCATION_AGE_MS - 1,
        },
        {
            // Fresh, but unavailable.
            driverId: "driver-4",
            latitude: 43.6560,
            longitude: -79.3832,
            heading: null,
            speed: null,
            cell: "cell-a",
            updatedAt: now - 1_000,
        },
        {
            // Available and fresh, but outside the search radius.
            driverId: "driver-5",
            latitude: 43.7500,
            longitude: -79.3832,
            heading: null,
            speed: null,
            cell: "cell-b",
            updatedAt: now - 1_000,
        },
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

    const service = new NearbyDriversSearch(
        locationRepository as any
    );

    return {
        service,
        h3,
        locationRepository,
        availabilityRepository,
        locations,
        now,
    };
}

describe("NearbyDriversFinder", () => {
    it("returns only fresh, available drivers within the requested radius", async () => {
        const {
            service,
            locationRepository,
            availabilityRepository,
        } = createFixture();

        const result = await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
            limit: 20,
        });

        assert.equal(result.total, 2);

        assert.deepEqual(
            result.drivers.map((driver: any) => driver.driverId),
            ["driver-1", "driver-2"],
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

        assert.equal(
            availabilityRepository.findAvailableDriverIds.mock.callCount(),
            1,
        );
    });

    it("uses H3 to retrieve cells covering the requested radius", async () => {
        const { service, h3 } = createFixture();

        await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
        });

        assert.deepEqual(
            h3.cellsWithinRadius.mock.calls[0]!.arguments,
            [43.6532, -79.3832, 5_000],
        );
    });

    it("removes duplicate driver IDs returned by H3 cell lookup", async () => {
        const { service, availabilityRepository } = createFixture();

        await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5_000,
        });

        const candidateIds =
            availabilityRepository.findAvailableDriverIds.mock.calls[0]!
                .arguments[0] as string[];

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
        assert.equal(result.total, 2);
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
                    latitude: 43.6540,
                    longitude: -79.3832,
                    heading: 90,
                    speed: 10,
                    cell: "cell-a",
                    updatedAt: Date.now() - 1_000,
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
