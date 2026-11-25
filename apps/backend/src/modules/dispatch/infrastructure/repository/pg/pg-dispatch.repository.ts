import type { Postgres } from "@infra/database/postgres/client.ts";
import type { DispatchSession } from "@modules/dispatch/domain/entities/dispatch-session.ts";
import type { ClaimOfferResult, CreateDispatchOfferInput, DispatchOfferRecord, DispatchRepository } from "@modules/dispatch/domain/repository/dispatch-repository.ts";

interface SessionRow {
    id: string;
    tenant_id: string;
    delivery_id: string;
    status: string;
    attempt: number;
    max_attempts: number;
    winner_offer_id: string | null;
}

interface OfferRow {
    id: string;
    dispatch_session_id: string;
    delivery_id: string;
    driver_id: string;
    status: string;
    offered_at: Date;
    expires_at: Date;
    responded_at: Date | null;
}


export class PgDispatchRepository implements DispatchRepository {
    constructor(private readonly database: Postgres) {}
    
    createSession(session: DispatchSession): Promise<void> {
        throw new Error("Method not implemented.");
    }

    findSessionById(id: string): Promise<DispatchSession | null> {
        throw new Error("Method not implemented.");
    }

    findSessionByDeliveryId(deliveryId: string): Promise<DispatchSession | null> {
        throw new Error("Method not implemented.");
    }

    createOffer(input: CreateDispatchOfferInput): Promise<DispatchOfferRecord> {
        return this.database.transaction(async (client) => {
            const sessionResult = await client.query<SessionRow>(
                `
                SELECT *
                FROM dispatch_sessions
                WHERE id = $1
                FOR UPDATE
                `,
                [input.dispatchSessionId],
            );

            const session = sessionResult.rows[0];

            if (!session) {
                throw new Error("Dispatch session not found");
            }

            if (
                session.status !== "SEARCHING" &&
                session.status !== "OFFERED"
            ) {
                throw new Error(
                `Cannot create an offer while session is ${session.status}`,
                );
            }

            if (session.attempt >= session.max_attempts) {
                throw new Error("Maximum dispatch attempts reached");
            }

            if (session.delivery_id !== input.deliveryId) {
                throw new Error("Offer delivery does not match dispatch session");
            }

            const inserted = await client.query<OfferRow>(
                `
                INSERT INTO dispatch_offers (
                    id,
                    dispatch_session_id,
                    delivery_id,
                    driver_id,
                    status,
                    offered_at,
                    expires_at
                )
                VALUES ($1, $2, $3, $4, 'PENDING', $5, $6)
                RETURNING *
                `,
                [
                    input.id,
                    input.dispatchSessionId,
                    input.deliveryId,
                    input.driverId,
                    input.offeredAt,
                    input.expiresAt,
                ],
            );

            const offer = inserted.rows[0];

            if (!offer) {
                throw new Error("Failed to create dispatch offer");
            }

            await client.query(
                `
                UPDATE dispatch_sessions
                SET
                    status = 'OFFERED',
                    attempt = attempt + 1,
                    revision = revision + 1,
                    updated_at = NOW()
                WHERE id = $1
                `,
                [input.dispatchSessionId],
            );

            // await insertDispatchOutboxEvent(client, {
            //     id: randomUUID(),
            //     aggregateId: input.dispatchSessionId,
            //     eventType: "dispatch.offer_created",
            //     occurredAt: input.offeredAt,
            //     payload: {
            //     offerId: input.id,
            //     dispatchSessionId: input.dispatchSessionId,
            //     deliveryId: input.deliveryId,
            //     driverId: input.driverId,
            //     expiresAt: input.expiresAt.toISOString(),
            //     },
            // });

            return offer;
        });
    }

    async findOfferById(offerId: string): Promise<DispatchOfferRecord | null> {
        const result = await this.database.query<OfferRow>(
            `
                SELECT *
                FROM dispatch_offers
                WHERE id = $1
            `,
            [offerId],
        );

        return result.rows[0] ?? null;
    }

    claimOffer(offerId: string, driverId: string, now: Date): Promise<ClaimOfferResult | null> {
        return this.database.transaction(async (client) => {
            // First read the session ID without locking the offer.
            const reference = await client.query<{
                dispatch_session_id: string;
            }>(
                `
                SELECT dispatch_session_id
                FROM dispatch_offers
                WHERE id = $1
                `,
                [offerId],
            );

            const sessionId = reference.rows[0]?.dispatch_session_id;

            if (!sessionId) return null;

            // Consistent lock order: session, then offer.
            const sessionResult = await client.query<SessionRow>(
                `
                SELECT *
                FROM dispatch_sessions
                WHERE id = $1
                FOR UPDATE
                `,
                [sessionId],
            );

            const session = sessionResult.rows[0];

            if (!session) return null;

            const offerResult = await client.query<OfferRow>(
                `
                SELECT *
                FROM dispatch_offers
                WHERE id = $1
                    AND dispatch_session_id = $2
                FOR UPDATE
                `,
                [offerId, sessionId],
            );

            const offer = offerResult.rows[0];

            if (!offer) return null;
            if (offer.driver_id !== driverId) return null;
            if (offer.status !== "PENDING") return null;
            if (offer.expires_at.getTime() <= now.getTime()) return null;

            if (session.status !== "OFFERED") return null;
            if (session.winner_offer_id !== null) return null;

            await client.query(
                `
                UPDATE dispatch_offers
                SET
                    status = 'ACCEPTING',
                    responded_at = $2
                WHERE id = $1
                `,
                [offerId, now],
            );

            await client.query(
                `
                UPDATE dispatch_sessions
                SET
                    status = 'ACCEPTING',
                    winner_offer_id = $2,
                    revision = revision + 1,
                    updated_at = $3
                WHERE id = $1
                `,
                [sessionId, offerId, now],
            );

            return {
                offerId,
                dispatchSessionId: sessionId,
                deliveryId: offer.delivery_id,
                driverId: offer.driver_id,
                tenantId: session.tenant_id,
            };
        });
    }

    finalizeAcceptedOffer(offerId: string, now: Date): Promise<boolean> {
        return this.database.transaction(async (client) => {
            const reference = await client.query<{
                dispatch_session_id: string;
            }>(
                `
                SELECT dispatch_session_id
                FROM dispatch_offers
                WHERE id = $1
                `,
                [offerId],
            );

            const sessionId = reference.rows[0]?.dispatch_session_id;

            if (!sessionId) return false;

            const sessionResult = await client.query<SessionRow>(
                `
                SELECT *
                FROM dispatch_sessions
                WHERE id = $1
                FOR UPDATE
                `,
                [sessionId],
            );

            const session = sessionResult.rows[0];

            if (!session) return false;

            const offerResult = await client.query<OfferRow>(
                `
                SELECT *
                FROM dispatch_offers
                WHERE id = $1
                    AND dispatch_session_id = $2
                FOR UPDATE
                `,
                [offerId, sessionId],
            );

            const offer = offerResult.rows[0];

            if (!offer) return false;

            // Make recovery idempotent.
            if (
                session.status === "ASSIGNED" &&
                session.winner_offer_id === offerId &&
                offer.status === "ACCEPTED"
            ) {
                return true;
            }

            if (
                session.status !== "ACCEPTING" ||
                session.winner_offer_id !== offerId ||
                offer.status !== "ACCEPTING"
            ) {
                return false;
            }

            await client.query(
                `
                UPDATE dispatch_offers
                SET status = 'ACCEPTED'
                WHERE id = $1
                `,
                [offerId],
            );

            await client.query(
                `
                UPDATE dispatch_sessions
                SET
                    status = 'ASSIGNED',
                    revision = revision + 1,
                    updated_at = $2
                WHERE id = $1
                `,
                [sessionId, now],
            );

            //   await insertDispatchOutboxEvent(client, {
            //     id: randomUUID(),
            //     aggregateId: sessionId,
            //     eventType: "dispatch.assignment_confirmed",
            //     occurredAt: now,
            //     payload: {
            //       offerId,
            //       dispatchSessionId: sessionId,
            //       deliveryId: offer.delivery_id,
            //       driverId: offer.driver_id,
            //     },
            //   });

            return true;
        });
    }

    rejectOffer(offerId: string, driverId: string, now: Date): Promise<boolean> {
        return this.database.transaction(async (client) => {
            const reference = await client.query<{
                dispatch_session_id: string;
            }>(
                `SELECT dispatch_session_id FROM dispatch_offers WHERE id = $1`,
                [offerId],
            );

            const sessionId = reference.rows[0]?.dispatch_session_id;

            if (!sessionId) return false;

            const sessionResult = await client.query<SessionRow>(
                `
                SELECT *
                FROM dispatch_sessions
                WHERE id = $1
                FOR UPDATE
                `,
                [sessionId],
            );

            const session = sessionResult.rows[0];

            if (!session || session.status !== "OFFERED") return false;

            const offerResult = await client.query<OfferRow>(
                `
                SELECT *
                FROM dispatch_offers
                WHERE id = $1
                    AND dispatch_session_id = $2
                FOR UPDATE
                `,
                [offerId, sessionId],
            );

            const offer = offerResult.rows[0];

            if (!offer) return false;
            if (offer.driver_id !== driverId) return false;
            if (offer.status !== "PENDING") return false;

            // An expired offer must be handled by expiration, not rejection.
            if (offer.expires_at.getTime() <= now.getTime()) return false;

            await client.query(
                `
                UPDATE dispatch_offers
                SET status = 'REJECTED', responded_at = $2
                WHERE id = $1
                `,
                [offerId, now],
            );

            await this.returnSessionToSearch(client, session, now);

            return true;
        });
    }

    expireOffer(offerId: string, now: Date): Promise<boolean> {
        return this.database.transaction(async (client) => {
            const reference = await client.query<{
                dispatch_session_id: string;
            }>(
                `SELECT dispatch_session_id FROM dispatch_offers WHERE id = $1`,
                [offerId],
            );

            const sessionId = reference.rows[0]?.dispatch_session_id;

            if (!sessionId) return false;

            const sessionResult = await client.query<SessionRow>(
                `
                SELECT *
                FROM dispatch_sessions
                WHERE id = $1
                FOR UPDATE
                `,
                [sessionId],
            );

            const session = sessionResult.rows[0];

            if (!session || session.status !== "OFFERED") return false;

            const offerResult = await client.query<OfferRow>(
                `
                SELECT *
                FROM dispatch_offers
                WHERE id = $1
                    AND dispatch_session_id = $2
                FOR UPDATE
                `,
                [offerId, sessionId],
            );

            const offer = offerResult.rows[0];

            if (!offer || offer.status !== "PENDING") return false;
            if (offer.expires_at.getTime() > now.getTime()) return false;

            await client.query(
                `
                UPDATE dispatch_offers
                SET status = 'EXPIRED', responded_at = $2
                WHERE id = $1
                `,
                [offerId, now],
            );

            await this.returnSessionToSearch(client, session, now);

            return true;
        });
    }

    private async returnSessionToSearch(
        client: import("pg").PoolClient,
        session: SessionRow,
        now: Date,
    ): Promise<void> {
        const exhausted = session.attempt >= session.max_attempts;

        await client.query(
            `
                UPDATE dispatch_sessions
                SET
                status = $2,
                revision = revision + 1,
                updated_at = $3
                WHERE id = $1
            `,
            [
                session.id,
                exhausted ? "EXHAUSTED" : "SEARCHING",
                now,
            ],
        );

        if (!exhausted) {
            // await insertDispatchOutboxEvent(client, {
            //     id: randomUUID(),
            //     aggregateId: session.id,
            //     eventType: "dispatch.retry_requested",
            //     occurredAt: now,
            //     payload: {
            //     dispatchSessionId: session.id,
            //     },
            // });
        }
    }

    releaseFailedWinner(offerId: string, now: Date): Promise<boolean> {
        return this.database.transaction(async (client) => {
            const reference = await client.query<{
                dispatch_session_id: string;
            }>(
                `SELECT dispatch_session_id FROM dispatch_offers WHERE id = $1`,
                [offerId],
            );

            const sessionId = reference.rows[0]?.dispatch_session_id;

            if (!sessionId) return false;

            const sessionResult = await client.query<SessionRow>(
                `
                SELECT *
                FROM dispatch_sessions
                WHERE id = $1
                FOR UPDATE
                `,
                [sessionId],
            );

            const session = sessionResult.rows[0];

            if (!session) return false;

            const offerResult = await client.query<OfferRow>(
                `
                SELECT *
                FROM dispatch_offers
                WHERE id = $1
                    AND dispatch_session_id = $2
                FOR UPDATE
                `,
                [offerId, sessionId],
            );

            const offer = offerResult.rows[0];

            if (!offer) return false;

            if (
                session.status !== "ACCEPTING" ||
                session.winner_offer_id !== offerId ||
                offer.status !== "ACCEPTING"
            ) {
                return false;
            }

            await client.query(
                `
                UPDATE dispatch_offers
                SET status = 'FAILED'
                WHERE id = $1
                `,
                [offerId],
            );

            const exhausted = session.attempt >= session.max_attempts;

            await client.query(
                `
                UPDATE dispatch_sessions
                SET
                    status = $2,
                    winner_offer_id = NULL,
                    revision = revision + 1,
                    updated_at = $3
                WHERE id = $1
                `,
                [
                sessionId,
                exhausted ? "EXHAUSTED" : "SEARCHING",
                now,
                ],
            );

            if (!exhausted) {
                // await insertDispatchOutboxEvent(client, {
                //     id: randomUUID(),
                //     aggregateId: sessionId,
                //     eventType: "dispatch.retry_requested",
                //     occurredAt: now,
                //     payload: {
                //         dispatchSessionId: sessionId,
                //     },
                // });
            }

            return true;
        });
    }

    async findPreviouslyOfferedDriverIds(dispatchSessionId: string): Promise<string[]> {
        const result = await this.database.query<{
            driver_id: string;
        }>(
            `
                SELECT DISTINCT driver_id
                FROM dispatch_offers
                WHERE dispatch_session_id = $1
            `,
            [dispatchSessionId],
        );

        return result.rows.map((row) => row.driver_id);
    }

    async markExhaustedIfNoCandidates(dispatchSessionId: string): Promise<void> {
        await this.database.transaction(async (client) => {
            const result = await client.query<SessionRow>(
                `
                SELECT *
                FROM dispatch_sessions
                WHERE id = $1
                FOR UPDATE
                `,
                [dispatchSessionId],
            );

            const session = result.rows[0];

            if (!session) return;

            if (
                session.status !== "SEARCHING" &&
                session.status !== "OFFERED"
            ) {
                return;
            }

            const pending = await client.query(
                `
                SELECT 1
                FROM dispatch_offers
                WHERE dispatch_session_id = $1
                    AND status = 'PENDING'
                LIMIT 1
                `,
                [dispatchSessionId],
            );

            if (pending.rowCount && pending.rowCount > 0) return;

            await client.query(
                `
                UPDATE dispatch_sessions
                SET
                    status = 'EXHAUSTED',
                    revision = revision + 1,
                    updated_at = NOW()
                WHERE id = $1
                `,
                [dispatchSessionId],
            );
        });
    }
}