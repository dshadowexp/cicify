

import type { DeliveryLifecycleRepository } from "@modules/delivery/domain/repository/delivery-lifecycle.repository.ts";
import { createCommandMetadata } from "../services/create-command-metadata.js";

export interface UnassignDriverInput {
    tenantId: string;
    deliveryId: string;
    expectedRevision: number;
    idempotencyKey: string;
}

export class UnassignDriverFromDelivery {
    constructor(
        private readonly repository: DeliveryLifecycleRepository,
    ) {}

    execute(input: UnassignDriverInput) {
        const metadata = createCommandMetadata({
            tenantId: input.tenantId,
            idempotencyKey: input.idempotencyKey,
            commandType: "UNASSIGN_DRIVER",
            payload: {
                deliveryId: input.deliveryId,
                expectedRevision: input.expectedRevision,
            },
        });

        return this.repository.unassignDriver({
            deliveryId: input.deliveryId,
            expectedRevision: input.expectedRevision,
            ...metadata,
        });
    }
}
