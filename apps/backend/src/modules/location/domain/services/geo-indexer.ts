import type { GeoCoordinates } from "@common/index.ts";

export interface GeoIndexer {
    index(coordinates: GeoCoordinates): string;
    neighbors(indexId: string, rings: number): string[];
    cellsWithinRadisu(latitude: number, longitude: number, radiusMeters: number): string[]
}