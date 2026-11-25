import type { WorkerRegistry } from "@infra/queue/index.ts";
import type { ExpireDriverOffer } from "@modules/dispatch/application/commands/expire-driver-offer.ts";
import type { DispatchOrchestrator } from "@modules/dispatch/application/services/dispatch-orchestrator.ts";


interface OfferJob {
    offerId: string;
}

interface DispatchRetryJob {
    dispatchSessionId: string;
}

export function registerDispatchWorkers(
    workers: WorkerRegistry,
    dependencies: {
        expireDriverOffer: ExpireDriverOffer;
        dispatchOrchestrator: DispatchOrchestrator;
        // acceptanceRecovery: AcceptanceRecovery;
    },
): void {
    workers.register<OfferJob>(
        "dispatch",
        "expire-offer",
        async (job) => {
            await dependencies.expireDriverOffer.execute(job.data.offerId);
        },
    );

    workers.register<DispatchRetryJob>(
        "dispatch",
        "dispatch-retry",
        async (job) => {
            await dependencies.dispatchOrchestrator.execute({
                dispatchSessionId: job.data.dispatchSessionId,
                deliveryId: '',
                tenantId: '',
                pickup: {
                    latitude: 0,
                    longitude: 0
                }
            });
        },
    );

    // workers.register<OfferJob>(
    //     "dispatch",
    //     "recover-acceptance",
    //     async (job) => {
    //         await dependencies.acceptanceRecovery.execute({
    //             offerId: job.data.offerId,
    //         });
    //     },
    // );
}