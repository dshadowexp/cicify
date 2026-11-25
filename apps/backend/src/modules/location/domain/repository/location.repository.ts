import type { DriverLocation } from "../entities/driver-location.ts";

export interface LocationRepository {
    updateMany(locs: DriverLocation[]): Promise<Set<string>>

    get(driverId: string): Promise<DriverLocation | null>;

    getMany(driverIds: string[]): Promise<(DriverLocation | null)[]>;

    getDriversInCells(cells: string[]): Promise<string[]>;

    remove(driverId: string): Promise<void>;

    findStaleDrivers(
        olderThanTimestamp: number,
        limit: number,
    ): Promise<string[]>;

    removeStale(
        driverIds: string[],
        cutoff: number,
    ): Promise<number>;
}