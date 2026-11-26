import type { DriverRepository } from "@modules/drivers/domain/repository/driver.repository.ts";

interface GetDriverAvailabilityDeps {
    driverRepo: DriverRepository;
}

export class GetDriverAvailability {
    constructor(private readonly deps: GetDriverAvailabilityDeps) {}

    async execute(driverIds: string[]) {
        return this.deps.driverRepo.findAvailableDriverIds(driverIds);
    }
}