export interface ActiveDelivery {
    deliveryId: string;
    assignmentVersion: number;
}

export interface ActiveDeliveryLookup {
    findByDriverId(
        driverId: string,
    ): Promise<ActiveDelivery | null>;

    findByDriverIds(
        driverIds: string[],
    ): Promise<Map<string, ActiveDelivery>>;
}