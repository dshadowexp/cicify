import { randomUUID } from "node:crypto";

import type { DispatchStartRepository } from "../ports/dispatch-start-repository.js";

import type { DispatchScheduler } from "../ports/dispatch-scheduler.js";

export interface StartDispatchInput {
    deliveryId: string;
    tenantId: string;
}

export class StartDispatch {
    constructor(
        private readonly repository: DispatchStartRepository,
        private readonly scheduler: DispatchScheduler,
    ) {}

    async execute(input: StartDispatchInput) {
        const session = await this.repository.createOrGetSession({
            id: randomUUID(),
            deliveryId: input.deliveryId,
            tenantId: input.tenantId,
            maxAttempts: 5,
            now: new Date(),
        });

        if (
            session.status === "SEARCHING" ||
            session.status === "OFFERED"
        ) {
            await this.scheduler.scheduleDispatchRetry(session.id, new Date());
        }

        return session;
    }
}