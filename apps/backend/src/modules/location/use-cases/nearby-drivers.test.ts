import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import { NearbyDrivers } from "./nearby-drivers.js";

describe("NearbyDrivers", () => {
    const now = 1_800_000_000_000;

    const h3 = {
        cellsWithinRadius: mock.fn(() => [
            "cell-a",
            "cell-b",
        ]),
    };

    const locations = [
        {
            driverId: "driver-1",
            latitude: 43.6540,
            longitude: -79.3832,
            heading: 90,
            speed: 10,
            cell: "cell-a",
            updatedAt: now - 1000,
        },
        {
            driverId: "driver-2",
            latitude: 43.6600,
            longitude: -79.3832,
            heading: null,
            speed: null,
            cell: "cell-b",
            updatedAt: now - 2000,
        },
        {
            driverId: "driver-3",
            latitude: 43.6550,
            longitude: -79.3832,
            heading: null,
            speed: null,
            cell: "cell-a",
            updatedAt: now - 20_000,
        },
    ];

    const locationRepository = {
        getDriversInCells: mock.fn(() => [
            "driver-1",
            "driver-2",
            "driver-3",
        ]),

        getMany: mock.fn(() => locations),
    };

    const availabilityRepository = {
        findAvailableDriverIds: mock.fn(() => 
            new Set(["driver-1", "driver-2"]),
        ),
    };

    const service = new NearbyDrivers(
        h3 as any,
        locationRepository as any
    );

    it("returns only fresh, available drivers within radius", async () => {
        const result = await service.execute({
            latitude: 43.6532,
            longitude: -79.3832,
            radiusMeters: 5000,
            limit: 20,
        });

        assert.deepStrictEqual(result.total, 2);

        assert.deepStrictEqual(
            result.drivers.map((driver) => driver.driverId),
         ["driver-1", "driver-2"]);

        assert.ok(
            result.drivers[0]!.distanceMeters < result.drivers[1]!.distanceMeters,
            ``
        );
    });

    it("rejects invalid search radius", async () => {
        await assert.rejects(
            async () => {
                await service.execute({
                    latitude: 43.6532,
                    longitude: -79.3832,
                    radiusMeters: 50_000,
                    limit: 20,
                });
            }
        );
    });
});