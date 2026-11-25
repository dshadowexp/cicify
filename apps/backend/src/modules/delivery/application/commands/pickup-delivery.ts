import type { DeliveryLifecycleRepository } from "@modules/delivery/domain/repository/delivery-lifecycle.repository.ts";
import { createCommandMetadata } from "../services/create-command-metadata.js";

export interface PickupDeliveryInput {
    tenantId: string;
    deliveryId: string;
    expectedRevision: number;
    idempotencyKey: string;
}

export class PickupDelivery {
    constructor(
        private readonly repository: DeliveryLifecycleRepository,
    ) {}

    execute(input: PickupDeliveryInput) {
        const metadata = createCommandMetadata({
            tenantId: input.tenantId,
            idempotencyKey: input.idempotencyKey,
            commandType: "PICKUP_DELIVERY",
            payload: {
                deliveryId: input.deliveryId,
                expectedRevision: input.expectedRevision,
            },
        });

        return this.repository.pickup({
            deliveryId: input.deliveryId,
            expectedRevision: input.expectedRevision,
            ...metadata,
        });
    }
}
