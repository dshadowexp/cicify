import type { DispatchRepository } from "@modules/dispatch/domain/repository/dispatch-repository.ts";
import type { DispatchScheduler } from "../ports/dispatch-scheduler.ts";

export class RejectDriverOffer {
    constructor(
        private readonly repository: DispatchRepository,
        private readonly scheduler: DispatchScheduler,
    ) {}

    async execute(input: {
        offerId: string;
        driverId: string;
    }): Promise<void> {
        const rejected = await this.repository.rejectOffer(
            input.offerId,
            input.driverId,
            new Date(),
        );

        if (rejected) {
            const offer = await this.repository.findOfferById(
                input.offerId,
            );

            if (offer) {
                await this.scheduler.scheduleDispatchRetry(
                    offer.dispatchSessionId,
                    new Date(),
                );
            }
        }
    }
}