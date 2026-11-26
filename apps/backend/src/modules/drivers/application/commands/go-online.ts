import { DriverAvailability, DriverStatus } from "@modules/drivers/domain/entities/driver.ts";
import type { DriverRepository } from "@modules/drivers/domain/repository/driver.repository.ts";


export class DriverNotFoundError extends Error {
    constructor(driverId: string) {
        super(`Driver ${driverId} was not found`);
        this.name = "DriverNotFoundError";
    }
}

export class DriverNotActiveError extends Error {
    constructor(driverId: string) {
        super(`Driver ${driverId} is not active`);
        this.name = "DriverNotActiveError";
    }
}

interface GoOnlineDeps {
    driverRepo: DriverRepository;
}

export class GoOnline {
    constructor(private readonly deps: GoOnlineDeps) {}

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
            DriverAvailability.AVAILABLE
        );

        if (!updated) {
            throw new DriverNotActiveError(driverId);
        }

        return updated;
    }
}