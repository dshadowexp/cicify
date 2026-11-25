import type { DispatchSession } from "../../domain/entities/dispatch-session.js";
import type { DispatchOffer } from "../../domain/entities/dispatch-offer.js";

export interface CreateDispatchOfferInput {
    id: string;
    dispatchSessionId: string;
    deliveryId: string;
    driverId: string;
    offeredAt: Date;
    expiresAt: Date;
}

export interface ClaimOfferResult {
    offerId: string,
    dispatchSessionId: string;
    deliveryId: string;
    driverId: string;
    tenantId: string;
}

export interface DispatchOfferRecord {
    id: string;
    dispatch_session_id: string;
    delivery_id: string;
    driver_id: string;
    status: string;
    offered_at: Date;
    expires_at: Date;
    responded_at: Date | null;
}

export interface DispatchRepository {
    createSession(
        session: DispatchSession,
    ): Promise<void>;

    findSessionById(
        id: string,
    ): Promise<DispatchSession | null>;

    findSessionByDeliveryId(
        deliveryId: string,
    ): Promise<DispatchSession | null>;

    createOffer(
        input: CreateDispatchOfferInput,
    ): Promise<DispatchOfferRecord>;

    findOfferById(
        offerId: string,
    ): Promise<DispatchOfferRecord | null>;

    claimOffer(
        offerId: string,
        driverId: string,
        now: Date,
    ): Promise<ClaimOfferResult | null>;

    finalizeAcceptedOffer(
        offerId: string,
        now: Date,
    ): Promise<boolean>;

    rejectOffer(
        offerId: string,
        driverId: string,
        now: Date,
    ): Promise<boolean>;

    expireOffer(
        offerId: string,
        now: Date,
    ): Promise<boolean>;
    /**
     * BEGIN;

SELECT dispatch_session_id
FROM dispatch_offers
WHERE id = $1
FOR UPDATE;

UPDATE dispatch_offers
SET
    status = 'EXPIRED',
    responded_at = $2
WHERE id = $1
  AND status = 'PENDING'
  AND expires_at <= $2;

-- Only schedule another attempt if the offer was actually expired
-- and the session is still OFFERED.

COMMIT;
     */

    releaseFailedWinner(
        offerId: string,
        now: Date,
    ): Promise<boolean>;

    findPreviouslyOfferedDriverIds(
        dispatchSessionId: string,
    ): Promise<string[]>;

    markExhaustedIfNoCandidates(
        dispatchSessionId: string,
    ): Promise<void>;
}