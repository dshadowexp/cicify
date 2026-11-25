import type { Principal } from "@cicify/shared-types";
import type { Postgres } from "@infra/database/postgres/client.ts";
import { PgDeliveryLifecycleRepository } from "./repository/pg/pg-delivery-lifycycle.repository.ts";
import { UnassignDriverFromDelivery } from "./application/commands/unassign-driver-from-delivery.ts";
import { ReassignDriverToDelivery } from "./application/commands/reassign-driver-to-delivery.ts";
import { PickupDelivery } from "./application/commands/pickup-delivery.ts";
import { CompleteDelivery } from "./application/commands/complete-delivery.ts";
import { CancelDelivery } from "./application/commands/cancel-delivery.ts";

export async function canSubscribeToDelivery(principal: Principal, deliveryId: string): Promise<boolean> {
    return true;
}

export function createDeliveryModule(database: Postgres) {
    const lifecycleRepository = new PgDeliveryLifecycleRepository(database);

    return {
        application: {
            commands: {
                unassignDriver: new UnassignDriverFromDelivery(lifecycleRepository),

                reassignDriver: new ReassignDriverToDelivery(lifecycleRepository),

                pickup: new PickupDelivery(lifecycleRepository),

                complete: new CompleteDelivery(lifecycleRepository),

                cancel: new CancelDelivery(lifecycleRepository),
            }
        }
    }
}