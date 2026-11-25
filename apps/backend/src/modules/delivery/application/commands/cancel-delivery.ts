import type { DeliveryLifecycleRepository } from "@modules/delivery/domain/repository/delivery-lifecycle.repository.ts";
import { createCommandMetadata } from "../services/create-command-metadata.js";

export interface CancelDeliveryInput {
    tenantId: string;
    deliveryId: string;
    expectedRevision: number;
    idempotencyKey: string;
}

export class CancelDelivery {
    constructor(
        private readonly repository: DeliveryLifecycleRepository,
    ) {}

    execute(input: CancelDeliveryInput) {
        const metadata = createCommandMetadata({
            tenantId: input.tenantId,
            idempotencyKey: input.idempotencyKey,
            commandType: "CANCEL_DELIVERY",
            payload: {
                deliveryId: input.deliveryId,
                expectedRevision: input.expectedRevision,
            },
        });

        return this.repository.cancel({
            deliveryId: input.deliveryId,
            expectedRevision: input.expectedRevision,
            ...metadata,
        });
    }
}
