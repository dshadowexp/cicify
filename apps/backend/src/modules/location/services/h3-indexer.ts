import type { GeoCoordinates } from "@common/index.ts";
import type { GeoIndexer } from "./../domain/services/geo-indexer.ts";
import {
    gridDisk,
    isValidCell,
    latLngToCell,
    getResolution,
    getHexagonEdgeLengthAvg,
    UNITS
} from "h3-js";

export class H3GeoIndexer implements GeoIndexer {
    private readonly resolution: number;

    constructor(resolution: number = 9) {
        if (
            !Number.isInteger(resolution) ||
            resolution < 0 ||
            resolution > 15
        ) {
            throw new Error("Invalid H3 resolution");
        }

        this.resolution = resolution;
    }

    index(coordinates: GeoCoordinates): string {
        return latLngToCell(
            coordinates.latitude,
            coordinates.longitude,
            this.resolution,
        );
    }

    neighbors(cell: string, rings: number): string[] {
        if (!isValidCell(cell)) {
            throw new Error("Invalid H3 cell");
        }

        if (getResolution(cell) !== this.resolution) {
            throw new Error("Unexpected H3 resolution");
        }

        if (!Number.isInteger(rings) || rings < 0) {
            throw new Error("Invalid ring count");
        }

        return gridDisk(cell, rings);
    }

    cellsWithinRadisu(latitude: number, longitude: number, radiusMeters: number): string[] {
        const origin = this.index({latitude, longitude});

        const edgeLength = getHexagonEdgeLengthAvg(this.resolution, UNITS.m);

        const k = Math.ceil(radiusMeters / edgeLength);

        return gridDisk(origin, k);
    }
}