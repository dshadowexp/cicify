import type { DriverRepository } from "@modules/drivers/domain/repository/driver.repository.ts";
import { DriverNotFoundError } from "../commands/go-online.ts";

interface GetDriverDeps {
    driverRepo: DriverRepository;
}

export class GetDriver {
    constructor(private readonly deps: GetDriverDeps) {}

    async execute(driverId: string) {
        const driver = await this.deps.driverRepo.findById(driverId);

        if (!driver) {
            throw new DriverNotFoundError(driverId);
        }

        return driver;
    }
}