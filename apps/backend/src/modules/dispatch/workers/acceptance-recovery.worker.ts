export interface PendingAcceptance {
    offerId: string;
    dispatchSessionId: string;
    deliveryId: string;
    driverId: string;
    tenantId: string;
}

export interface AcceptanceRecoveryRepository {
    findPendingAcceptances(
        limit: number,
    ): Promise<PendingAcceptance[]>;
}

export interface AcceptanceRecoveryHandler {
    recover(acceptance: PendingAcceptance): Promise<void>;
}

export class AcceptanceRecoveryWorker {
    constructor(
        private readonly repository: AcceptanceRecoveryRepository,
        private readonly handler: AcceptanceRecoveryHandler,
    ) {}

    async runOnce(): Promise<number> {
        const acceptances =
            await this.repository.findPendingAcceptances(50);

        for (const acceptance of acceptances) {
            try {
                await this.handler.recover(acceptance);
            } catch (error) {
                // Log the failure; leave it eligible for a later retry.
                console.error(
                    `Acceptance recovery failed for ${acceptance.offerId}`,
                    error,
                );
            }
        }

        return acceptances.length;
    }
}
/**
 * The query for pending acceptances:
 * 
 * SELECT
    offer.id AS offer_id,
    session.id AS dispatch_session_id,
    session.delivery_id,
    offer.driver_id,
    session.tenant_id
FROM dispatch_offers AS offer
JOIN dispatch_sessions AS session
    ON session.id = offer.dispatch_session_id
WHERE offer.status = 'ACCEPTING'
  AND session.status = 'ACCEPTING'
  AND session.winner_offer_id = offer.id
ORDER BY offer.responded_at
LIMIT $1;
 */