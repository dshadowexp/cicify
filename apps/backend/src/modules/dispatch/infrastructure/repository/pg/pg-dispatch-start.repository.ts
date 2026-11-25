import type { Postgres } from "@infra/database/postgres/client.ts";

interface CreateOrGetSessionInput {
  id: string;
  tenantId: string;
  deliveryId: string;
  maxAttempts: number;
}

interface DispatchSessionRow {
  id: string;
  tenant_id: string;
  delivery_id: string;
  status: string;
  attempt: number;
  max_attempts: number;
  revision: number;
}

export class PgDispatchStartRepository {
    constructor(private readonly database: Postgres) {}

    async createOrGetSession(
        input: CreateOrGetSessionInput,
    ): Promise<DispatchSessionRow> {
        return this.database.transaction(async (client) => {
            await client.query(
                `
                INSERT INTO dispatch_sessions (
                    id,
                    tenant_id,
                    delivery_id,
                    max_attempts
                )
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (delivery_id) DO NOTHING
                `,
                [
                input.id,
                input.tenantId,
                input.deliveryId,
                input.maxAttempts,
                ],
            );

            const result = await client.query<DispatchSessionRow>(
                `
                SELECT *
                FROM dispatch_sessions
                WHERE delivery_id = $1
                FOR UPDATE
                `,
                [input.deliveryId],
            );

            const session = result.rows[0];

            if (!session) {
                throw new Error("Unable to create or retrieve dispatch session");
            }

            if (session.tenant_id !== input.tenantId) {
                throw new Error("Dispatch session tenant mismatch");
            }

            return session;
        });
    }
}