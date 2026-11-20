import { geoCoordinatesSchema } from "@common/domain/location.ts";
import type { GeoIndexer } from "../domain/services/geo-indexer.ts";
import type { DriverLocation } from "../domain/entities/driver-location.ts";
import type { DriverLocationRepository } from "../domain/repository/location.repository.ts";

export interface NearbyDriversInput {
    latitude: number;
    longitude: number;
    radiusMeters: number;
    limit?: number;
}

export type NearbyDriver = DriverLocation & {
    distanceMeters: number;
};

export interface NearbyDriversResult {
    drivers: NearbyDriver[];
    total: number;
}

export class NearbyDrivers {
    private readonly h3: GeoIndexer;
    private readonly repository: DriverLocationRepository;

    constructor(
        h3: GeoIndexer,
        repository: DriverLocationRepository,
    ) {
        this.h3 = h3;
        this.repository = repository;
    }

    async execute(
        input: NearbyDriversInput,
    ): Promise<NearbyDriversResult> {
        if (
            !Number.isFinite(input.radiusMeters) ||
            input.radiusMeters < 0
        ) {
            throw new RangeError("Invalid radius");
        }

        const limit = input.limit ?? 50;
        if (!Number.isInteger(limit) || limit < 0) {
            throw new RangeError("Invalid result limit");
        }

        const origin = geoCoordinatesSchema.parse({
            latitude: input.latitude,
            longitude: input.longitude,
        });

        const originIndex = this.h3.index(origin);

        const cells = this.h3.neighbors(originIndex, input.radiusMeters);

        const candidates = [
            ...new Set(await this.repository.getDriversInCells(cells)),
        ];

        const locations = await this.repository.getMany(candidates);

        const nearbyD = locations
            .filter((location): location is DriverLocation =>
                location !== null
            )
            .map((location) => ({
                ...location,
                distanceMeters: haversineDistance(
                    origin.latitude,
                    origin.longitude,
                    location.coordinates.latitude,
                    location.coordinates.longitude,
                ),
            }))
            .filter(
                (location) =>
                    location.distanceMeters <= input.radiusMeters,
            )
            .sort(
                (a, b) => a.distanceMeters - b.distanceMeters,
            )
            .slice(0, limit);

        return {
            drivers: nearbyD,
            total: nearbyD.length
        }
    }
}

function haversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
): number {
    const R = 6_371_000;
    const toRadians = (degrees: number) =>
        (degrees * Math.PI) / 180;

    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a = Math.min(
        1,
        Math.sin(dLat / 2) ** 2 +
            Math.cos(toRadians(lat1)) *
                Math.cos(toRadians(lat2)) *
                Math.sin(dLon / 2) ** 2,
    );

    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
