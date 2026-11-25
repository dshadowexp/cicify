import { geoCoordinatesSchema } from "@common/domain/location.ts";
import type { DriverLocation } from "../domain/entities/driver-location.ts";
import type { LocationRepository } from "../domain/repository/location.repository.ts";
import { H3 } from "../domain/services/geo-indexer.ts";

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

interface NearbyDriversDeps {
    locationRepo: LocationRepository
}

const MAX_RADIUS_METERS = 50_000;
const MAX_RESULT_LIMIT = 100;
const MAX_LOCATION_AGE_MS = 30_000;

export class NearbyDriversSearch {
    private readonly deps: NearbyDriversDeps;

    constructor(deps: NearbyDriversDeps) {
        this.deps = deps;
    }

    async execute(input: NearbyDriversInput): Promise<NearbyDriversResult> {
        if (
            !Number.isFinite(input.radiusMeters) ||
            input.radiusMeters < 0 ||
            input.radiusMeters > MAX_RADIUS_METERS
        ) {
            throw new RangeError("Invalid radius");
        }

        const limit = input.limit ?? 50;
        if (
            !Number.isInteger(limit) ||
            limit <= 0 ||
            limit > MAX_RESULT_LIMIT
        ) {
            throw new RangeError("Invalid result limit");
        }

        const origin = geoCoordinatesSchema.parse({
            latitude: input.latitude,
            longitude: input.longitude,
        });

        const cells = H3.cellsWithinRadius(
            origin.latitude,
            origin.longitude,
            input.radiusMeters,
        );

        const candidateIds = [
            ...new Set(await this.deps.locationRepo.getDriversInCells(cells)),
        ];

        if (candidateIds.length === 0) {
            return {
                drivers: [],
                total: 0,
            };
        }

        const locations = await this.deps.locationRepo.getMany(candidateIds);

        const now = Date.now();
        const nearbyD = locations
            .filter((location): location is DriverLocation =>
                location !== null
            )
            .filter(
                (location) =>
                    now - location.timestamp <= MAX_LOCATION_AGE_MS &&
                    now >= location.timestamp,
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
    const EARTH_RADIUS_METERS = 6_371_000;
    const toRadians = (degrees: number) =>
        (degrees * Math.PI) / 180;

    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const boundedA = Math.min(
        1,
        Math.sin(dLat / 2) ** 2 +
            Math.cos(toRadians(lat1)) *
                Math.cos(toRadians(lat2)) *
                Math.sin(dLon / 2) ** 2,
    );

    return (
        2 *
        EARTH_RADIUS_METERS *
        Math.atan2(
            Math.sqrt(boundedA),
            Math.sqrt(1 - boundedA),
        )
    );
}
