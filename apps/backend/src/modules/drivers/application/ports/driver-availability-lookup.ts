export interface DriverAvailabilityLookup {
    findAvailableDriverIds(
        driverIds: string[]
    ): Promise<Set<string>>;
}