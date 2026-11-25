import type { DeliveryLifecycleRepository } from "@modules/delivery/domain/repository/delivery-lifecycle.repository.ts";
import { createCommandMetadata } from "../services/create-command-metadata.js";

export interface CompleteDeliveryInput {
    tenantId: string;
    deliveryId: string;
    expectedRevision: number;
    idempotencyKey: string;
}

export class CompleteDelivery {
    constructor(
        private readonly repository: DeliveryLifecycleRepository,
    ) {}

    execute(input: CompleteDeliveryInput) {
        const metadata = createCommandMetadata({
            tenantId: input.tenantId,
            idempotencyKey: input.idempotencyKey,
            commandType: "COMPLETE_DELIVERY",
            payload: {
                deliveryId: input.deliveryId,
                expectedRevision: input.expectedRevision,
            },
        });

        return this.repository.complete({
            deliveryId: input.deliveryId,
            expectedRevision: input.expectedRevision,
            ...metadata,
        });
    }
}
