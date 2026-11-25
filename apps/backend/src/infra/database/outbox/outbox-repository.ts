import type { Postgres } from "@infra/database/postgres/client.ts";
import type { OutboxEvent, OutboxRepository } from "./outbox-event.ts";

interface OutboxRow {
    id: string;
    aggregate_type: string;
    aggregate_id: string;
    event_type: string;
    payload: unknown;
    occurred_at: Date;
    attempts: number;
    event_sequence: string;
}

export class PgOutboxRepository implements OutboxRepository {
    constructor(private readonly database: Postgres) {}

    async claimBatch(
        limit: number,
        lockToken: string,
    ): Promise<OutboxEvent[]> {
        return this.database.transaction(async (client) => {
            const result = await client.query<OutboxRow>(
                `
                WITH candidates AS (
                    SELECT current.id
                    FROM outbox_events AS current
                    WHERE current.processed_at IS NULL
                      AND current.dead_lettered_at IS NULL
                      AND current.available_at <= NOW()
                      AND (
                          current.locked_at IS NULL
                          OR current.locked_at <
                              NOW() - INTERVAL '2 minutes'
                      )
                      AND NOT EXISTS (
                          SELECT 1
                          FROM outbox_events AS earlier
                          WHERE earlier.aggregate_type =
                                current.aggregate_type
                            AND earlier.aggregate_id =
                                current.aggregate_id
                            AND earlier.processed_at IS NULL
                            AND (
                                earlier.created_at,
                                earlier.id
                            ) < (
                                current.created_at,
                                current.id
                            )
                      )
                    ORDER BY current.created_at, current.id
                    LIMIT $1
                    FOR UPDATE OF current SKIP LOCKED
                )
                UPDATE outbox_events AS event
                SET
                    locked_at = NOW(),
                    lock_token = $2,
                    attempts = attempts + 1
                FROM candidates
                WHERE event.id = candidates.id
                RETURNING
                    event.id,
                    event.aggregate_type,
                    event.aggregate_id,
                    event.event_type,
                    event.payload,
                    event.occurred_at,
                    event.attempts
                `,
                [limit, lockToken],
            );

            return result.rows.map((row) => ({
                id: row.id,
                type: row.event_type,
                aggregateType: row.aggregate_type,
                aggregateId: row.aggregate_id,
                occurredAt: row.occurred_at,
                payload: row.payload,
                attempts: row.attempts,
                eventSequence: row.event_sequence,
            }));
        });
    }

    async markProcessed(
        id: string,
        lockToken: string,
    ): Promise<void> {
        const result = await this.database.query(
            `
            UPDATE outbox_events
            SET
                processed_at = NOW(),
                locked_at = NULL,
                lock_token = NULL,
                last_error = NULL
            WHERE id = $1
              AND lock_token = $2
              AND processed_at IS NULL
            `,
            [id, lockToken],
        );

        if (result.rowCount !== 1) {
            throw new Error(`Could not mark outbox event ${id} as processed`);
        }
    }

    async markFailed(input: {
        eventId: string;
        lockToken: string;
        error: string;
        delayMs: number;
        maxAttempts: number;
    }): Promise<void> {
        await this.database.query(
            `
            UPDATE outbox_events
            SET
                last_error = $3,
                locked_at = NULL,
                lock_token = NULL,
                available_at = NOW() + ($4 * INTERVAL '1 millisecond'),
                dead_lettered_at = CASE
                WHEN attempts >= $5 THEN NOW()
                ELSE NULL
                END
            WHERE id = $1
                AND lock_token = $2
                AND processed_at IS NULL
            `,
            [
                input.eventId,
                input.lockToken,
                input.error.slice(0, 4_000),
                input.delayMs,
                input.maxAttempts,
            ],
        );
    }
}