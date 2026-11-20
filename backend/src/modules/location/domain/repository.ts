import type { DriverLocation } from "../../../common/index.ts";

export interface LocationRepository {
    updateMany(
        locations: DriverLocation[],
    ): Promise<void>;

    get(driverId: string): Promise<DriverLocation | null>;

    getMany(
        driverIds: string[],
    ): Promise<(DriverLocation | null)[]>;

    getDriversInCells(
        cells: string[],
    ): Promise<string[]>;

    remove(driverId: string): Promise<void>;

    findStaleDrivers(
        olderThanTimestamp: number,
        limit: number,
    ): Promise<string[]>;
}