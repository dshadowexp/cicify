import { latLngToCell, gridDisk, UNITS, getHexagonEdgeLengthAvg } from "h3-js";

export const DRIVER_RES = 8; // ~0.74 km² cells, edge ~460m; good for city dispatch

const EDGE_LENGTH_METERS = getHexagonEdgeLengthAvg(
    DRIVER_RES,
    UNITS.m,
);
const CELL_CENTER_SPACING_METERS = Math.sqrt(3) * EDGE_LENGTH_METERS;

export const H3 = {
    cell: (lat: number, lng: number) => latLngToCell(lat, lng, DRIVER_RES),
    neighbors: (cell: string, level: number) => gridDisk(cell, level), // cell + k rings around it
    cellsWithinRadius: (latitude: number, longitude: number, radiusMeters: number): string[] => {
        const origin = latLngToCell(latitude, longitude, DRIVER_RES);
        const rings = Math.ceil(radiusMeters / CELL_CENTER_SPACING_METERS) + 1;
        return gridDisk(origin, rings);
    }
};