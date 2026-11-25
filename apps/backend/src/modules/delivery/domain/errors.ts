export class InvalidDeliveryStateError extends Error {
    constructor(
        message: string,
    ) {
        super(message);
        this.name = "InvalidDeliveryStateError";
    }
}

export class AssignmentConflictError extends Error {
    constructor(
        message: string,
    ) {
        super(message);
        this.name = "AssignmentConflictError";
    }
}

export class DeliveryNotFoundError extends Error {
    constructor(deliveryId: string) {
        super(`Delivery ${deliveryId} was not found`);
        this.name = "DeliveryNotFoundError";
    }
}