import type { DispatchRepository } from "@modules/dispatch/domain/repository/dispatch-repository.ts";
import type { DispatchScheduler } from "../ports/dispatch-scheduler.ts";

export class ExpireDriverOffer {
    constructor(
        private readonly repository: DispatchRepository,
        private readonly scheduler: DispatchScheduler,
    ) {}

    async execute(offerId: string): Promise<void> {
        const expired = await this.repository.expireOffer(
            offerId,
            new Date(),
        );

        if (!expired) return;

        const offer = await this.repository.findOfferById(offerId);

        if (offer) {
            await this.scheduler.scheduleDispatchRetry({
                dispatchSessionId: offer.dispatch_session_id,
                runAt: new Date(),
                idempotencyKey: ''
            });
        }
    }
}