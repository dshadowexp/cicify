
import type { DriverRepository } from "@modules/drivers/domain/repository/driver.repository.ts";
import {
    DriverNotActiveError,
    DriverNotFoundError,
} from "./go-online.ts";
import { DriverAvailability, DriverStatus } from "@modules/drivers/domain/entities/driver.ts";

interface GoOfflineDeps {
    driverRepo: DriverRepository;
}

export class GoOffline {
    constructor(private readonly deps: GoOfflineDeps) {}

    async execute(driverId: string) {
        const driver = await this.deps.driverRepo.findById(driverId);

        if (!driver) {
            throw new DriverNotFoundError(driverId);
        }

        if (driver.status !== DriverStatus.ACTIVE) {
            throw new DriverNotActiveError(driverId);
        }

        const updated = await this.deps.driverRepo.setAvailability(
            driverId,
            DriverAvailability.OFFLINE
        );

        if (!updated) {
            throw new DriverNotActiveError(driverId);
        }

        return updated;
    }
}