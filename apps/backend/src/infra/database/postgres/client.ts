import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { Config } from "@config/index.ts";

export const postgresClient = new Pool({
    host: Config.postgresHost,
    port: Config.postgresPort,
    database: Config.postgresDatabase,
    user: Config.postgresUser,
    password: Config.postgresPassword,

    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
});

postgresClient.on("error", (error) => {
    console.error("Unexpected PostgreSQL pool error", error);
});

export class Postgres {
    readonly pool: Pool;

    constructor(connectionString: string) {
        this.pool = new Pool({
            connectionString,
            max: 20,
            idleTimeoutMillis: 30_000,
            connectionTimeoutMillis: 5_000,
            statement_timeout: 10_000,
            application_name: "marketplace-api",
        });

        this.pool.on("error", (error) => {
            // Replace with your structured logger.
            console.error("Unexpected PostgreSQL pool error", error);
        });
    }

    query<T extends QueryResultRow = QueryResultRow>(
        text: string,
        values: unknown[] = [],
    ) {
        return this.pool.query<T>(text, values);
    }

    async transaction<T>(
        callback: (client: PoolClient) => Promise<T>,
    ): Promise<T> {
        const client = await this.pool.connect();

        try {
            await client.query("BEGIN");

            const result = await callback(client);

            await client.query("COMMIT");

            return result;
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    }

    async close(): Promise<void> {
        await this.pool.end();
    }
}
