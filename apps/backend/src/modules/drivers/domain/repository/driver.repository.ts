import type { Driver, DriverAvailability } from "../entities/driver.ts";


export interface DriverRepository {
    findById(driverId: string): Promise<Driver | null>;

    findByUserId(userId: string): Promise<Driver | null>;

    setAvailability(
        driverId: string,
        availability: DriverAvailability
    ): Promise<Driver | null>;

    findAvailableDriverIds(
        driverIds: string[]
    ): Promise<Set<string>>;
}