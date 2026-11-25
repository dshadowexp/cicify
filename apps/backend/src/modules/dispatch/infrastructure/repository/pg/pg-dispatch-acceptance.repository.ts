import type { Postgres } from "@infra/database/postgres/client.ts";

export interface ClaimedOffer {
    offerId: string;
    dispatchSessionId: string;
    deliveryId: string;
    driverId: string;
    tenantId: string;
}

export class PgDispatchAcceptanceRepository {
    constructor(private readonly database: Postgres) {}

    async claimOffer(
        offerId: string,
        driverId: string,
        now: Date,
    ): Promise<ClaimedOffer | null> {
        return this.database.transaction(async (client) => {
            const offerResult = await client.query<{
                id: string;
                dispatch_session_id: string;
                delivery_id: string;
                driver_id: string;
                status: string;
                expires_at: Date;
            }>(
                `
                SELECT
                    id,
                    dispatch_session_id,
                    delivery_id,
                    driver_id,
                    status,
                    expires_at
                FROM dispatch_offers
                WHERE id = $1
                FOR UPDATE
                `,
                [offerId],
            );

            const offer = offerResult.rows[0];

            if (
                !offer ||
                offer.driver_id !== driverId ||
                offer.status !== "PENDING" ||
                offer.expires_at <= now
            ) {
                return null;
            }

            const sessionResult = await client.query<{
                id: string;
                delivery_id: string;
                status: string;
                winner_offer_id: string | null;
                tenant_id: string;
            }>(
                `
                SELECT
                    id,
                    delivery_id,
                    status,
                    winner_offer_id,
                    tenant_id
                FROM dispatch_sessions
                WHERE id = $1
                FOR UPDATE
                `,
                [offer.dispatch_session_id],
            );

            const session = sessionResult.rows[0];

            if (
                !session ||
                session.status !== "OFFERED" ||
                session.winner_offer_id !== null
            ) {
                return null;
            }

            const offerUpdate = await client.query(
                `
                UPDATE dispatch_offers
                SET
                    status = 'ACCEPTING',
                    responded_at = $2
                WHERE id = $1
                  AND status = 'PENDING'
                `,
                [offerId, now],
            );

            if (offerUpdate.rowCount !== 1) {
                return null;
            }

            const sessionUpdate = await client.query(
                `
                UPDATE dispatch_sessions
                SET
                    status = 'ACCEPTING',
                    winner_offer_id = $2,
                    revision = revision + 1,
                    updated_at = $3
                WHERE id = $1
                  AND status = 'OFFERED'
                  AND winner_offer_id IS NULL
                `,
                [session.id, offerId, now],
            );

            if (sessionUpdate.rowCount !== 1) {
                throw new Error("Could not claim dispatch winner");
            }

            return {
                offerId,
                dispatchSessionId: session.id,
                deliveryId: session.delivery_id,
                driverId,
                tenantId: session.tenant_id,
            };
        });
    }
}