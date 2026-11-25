export interface AssignDriverInput {
    deliveryId: string;
    driverId: string;
    idempotencyKey: string;
    tenantId: string;
}

export interface DeliveryAssignmentResult {
    replayed: boolean;
    deliveryId: string;
    driverId: string;
    assignmentVersion: number;
}

export interface DeliveryAssignment {  
    assignDriver(
        input: AssignDriverInput,
    ): Promise<DeliveryAssignmentResult>;
}