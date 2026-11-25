import { DeliveryNotFoundError } from "@modules/delivery/domain/errors.ts";
import type { DeliveryRepository } from "@modules/delivery/domain/repository/delivery.repository.ts";

export interface AssignDriverInput {
    deliveryId: string;
    driverId: string;
}

export class AssignDriverToDelivery {
    constructor(
        private readonly repository: DeliveryRepository,
    ) {}

    async execute(input: AssignDriverInput): Promise<void> {
        const delivery = await this.repository.findById(
            input.deliveryId,
        );

        if (!delivery) {
            throw new DeliveryNotFoundError(input.deliveryId);
        }

        // Capture the revision before changing the aggregate.
        const expectedRevision = delivery.revision;

        // Execute the domain operation.
        const event = delivery.assignDriver(input.driverId);

        // Persist the aggregate and its event atomically.
        await this.repository.save(
            delivery,
            expectedRevision,
            [event],
        );
    }
}