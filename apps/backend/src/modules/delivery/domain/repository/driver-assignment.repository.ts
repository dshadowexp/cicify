import type { DeliveryAssignment } from "../value-objects/delivery-assignment.ts";

export interface AssignDriverInput {
    deliveryId: string;
    driverId: string;
}

export interface DeliveryAssignmentRepository {
    assignDriver(input: AssignDriverInput): Promise<{
        deliveryId: string;
        driverId: string;
        assignmentVersion: number;
    }>;
}

export class AssignDriverToDelivery {
    private readonly repository: DeliveryAssignmentRepository;

    constructor(repository: DeliveryAssignmentRepository) {
        this.repository = repository;
    }

    async execute(input: AssignDriverInput) {
        return this.repository.assignDriver(input);
    }
}


export interface DriverAssignmentRepository {
    set(driverId: string, a: { deliveryId: string; orderId: string }): Promise<void>;
    clear(driverId: string): Promise<void>;
    get(driverId: string): Promise<{ deliveryId: string; orderId: string } | null>;
    getMany(driverIds: string[]): Promise<(DeliveryAssignment | null)[]>;
}