import type { WorkerRegistry } from "@infra/queue/index.ts";
import type { DispatchScheduler } from "@modules/dispatch/application/ports/dispatch-scheduler.ts";

interface OfferCreatedPayload {
    offerId: string;
    dispatchSessionId: string;
    deliveryId: string;
    driverId: string;
    expiresAt: string;
}

interface RetryRequestedPayload {
    dispatchSessionId: string;
}

interface EventJob<TPayload> {
    event: {
        id: string;
        type: string;
        payload: TPayload;
    };
    consumer: string;
}

export function registerDispatchEventWorkers(
    workers: WorkerRegistry,
    scheduler: DispatchScheduler,
): void {
    workers.register<EventJob<OfferCreatedPayload>>(
        "dispatch",
        "schedule-offer-expiration",
        async (job) => {
            const { event } = job.data;
            const payload = event.payload;

            await scheduler.scheduleOfferExpiration({
                offerId: payload.offerId,
                expiresAt: new Date(payload.expiresAt),
                idempotencyKey: `expire-offer-${payload.offerId}`,
            });
        },
    );

    workers.register<EventJob<RetryRequestedPayload>>(
        "dispatch",
        "schedule-dispatch-retry",
        async (job) => {
            const payload = job.data.event.payload;

            await scheduler.scheduleDispatchRetry({
                dispatchSessionId: payload.dispatchSessionId,
                runAt: new Date(Date.now() + 1_000),
                idempotencyKey:
                `dispatch-retry-${job.data.event.id}`,
            });
        },
    );
}