import { Pool } from "pg";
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