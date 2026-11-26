export enum DriverStatus {
    PENDING = "PENDING",
    ACTIVE = "ACTIVE",
    SUSPENDED = "SUSPENDED",
}

export enum DriverAvailability {
    OFFLINE = "OFFLINE",
    AVAILABLE = "AVAILABLE",
}

export interface Driver {
    id: string;
    userId: string;

    status: DriverStatus;
    availability: DriverAvailability;

    createdAt: Date;
    updatedAt: Date;
}