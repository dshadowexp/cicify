import { QUEUE_NAMES, type JobQueue } from "@infra/queue/index.ts";
import type { DispatchScheduler } from "@modules/dispatch/application/ports/dispatch-scheduler.ts";

export class BullMqDispatchScheduler implements DispatchScheduler {
    constructor(private readonly queue: JobQueue) {}
    
    async scheduleOfferExpiration(input: {
        offerId: string;
        expiresAt: Date;
        idempotencyKey: string;
    }): Promise<void> {
        await this.queue.add(
            QUEUE_NAMES.dispatch,
            "expire-offer",
            { offerId: input.offerId },
            {
                jobId: input.idempotencyKey,
                delay: Math.max(
                    0,
                    input.expiresAt.getTime() - Date.now(),
                ),
                attempts: 5,
            },
        );
    }

    async scheduleDispatchRetry(input: {
        dispatchSessionId: string;
        runAt: Date;
        idempotencyKey: string;
    }): Promise<void> {
        await this.queue.add(
            QUEUE_NAMES.dispatch,
            "dispatch-retry",
            {
                dispatchSessionId: input.dispatchSessionId,
            },
            {
                jobId: input.idempotencyKey,
                delay: Math.max(
                    0,
                    input.runAt.getTime() - Date.now(),
                ),
                attempts: 5,
            },
        );
    }

    async scheduleAcceptanceRecovery(input: {
        offerId: string;
        runAt: Date;
        idempotencyKey: string;
    }): Promise<void> {
        await this.queue.add(
            QUEUE_NAMES.dispatch,
            "recover-acceptance",
            { offerId: input.offerId },
            {
                jobId: input.idempotencyKey,
                delay: Math.max(
                    0,
                    input.runAt.getTime() - Date.now(),
                ),
                attempts: 10,
            },
        );
    }
}