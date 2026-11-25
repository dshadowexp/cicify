

import type { DeliveryLifecycleRepository } from "@modules/delivery/domain/repository/delivery-lifecycle.repository.ts";
import { createCommandMetadata } from "../services/create-command-metadata.js";

export interface ReassignDriverInput {
    tenantId: string;
    deliveryId: string;
    newDriverId: string;
    expectedRevision: number;
    idempotencyKey: string;
}

export class ReassignDriverToDelivery {
    constructor(
        private readonly repository: DeliveryLifecycleRepository,
    ) {}

    execute(input: ReassignDriverInput) {
        const metadata = createCommandMetadata({
            tenantId: input.tenantId,
            idempotencyKey: input.idempotencyKey,
            commandType: "REASSIGN_DRIVER",
            payload: {
                deliveryId: input.deliveryId,
                newDriverId: input.newDriverId,
                expectedRevision: input.expectedRevision,
            },
        });

        return this.repository.reassignDriver({
            deliveryId: input.deliveryId,
            newDriverId: input.newDriverId,
            expectedRevision: input.expectedRevision,
            ...metadata,
        });
    }
}
