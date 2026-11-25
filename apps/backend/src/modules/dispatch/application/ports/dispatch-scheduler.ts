export interface DispatchScheduler {
    scheduleOfferExpiration(input: {
        offerId: string;
        expiresAt: Date;
        idempotencyKey: string;
    }): Promise<void>;

    scheduleDispatchRetry(input: {
        dispatchSessionId: string;
        runAt: Date;
        idempotencyKey: string;
    }): Promise<void>;

    scheduleAcceptanceRecovery(input: {
        offerId: string;
        runAt: Date;
        idempotencyKey: string;
    }): Promise<void>;
}