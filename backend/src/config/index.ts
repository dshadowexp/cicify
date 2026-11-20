import { resolve } from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

function parseConfig<TSchema extends z.ZodType>(
    schema: TSchema,
    env: Record<string, string | undefined> = process.env,
): z.infer<TSchema> {
    return schema.parse(env);
}

function loadConfig<TSchema extends z.ZodType>(
    schema: TSchema,
    envPath = resolve(process.cwd(), ".env"),
): z.infer<TSchema> {
    dotenv.config({ path: envPath });
    return parseConfig(schema);
}

export const envSchema = z.object({
    REDIS_USERNAME: z.string().trim().min(1),
    REDIS_PASSWORD: z.string().trim().min(1),
    REDIS_HOST: z.string().trim().min(1),
    REDIS_PORT: z.coerce.number().int().min(1).max(65535),
    POSTGRES_HOST: z.string().trim().min(1).default("localhost"),
    POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
    POSTGRES_DATABASE: z.string().trim().min(1).default("rides"),
    POSTGRES_USER: z.string().trim().min(1).default("postgres"),
    POSTGRES_PASSWORD: z.string().default("postgres"),
    KAFKA_BROKERS: z.string().trim().min(1)
        .transform((brokers) => brokers.split(",").map((broker) => broker.trim()))
        .pipe(z.array(z.string().min(1)).min(1)),
    
}).transform((env) => ({
    redisUsername: env.REDIS_USERNAME,
    redisPassword: env.REDIS_PASSWORD,
    redisHost: env.REDIS_HOST,
    redisPort: env.REDIS_PORT,
    postgresHost: env.POSTGRES_HOST,
    postgresPort: env.POSTGRES_PORT,
    postgresDatabase: env.POSTGRES_DATABASE,
    postgresUser: env.POSTGRES_USER,
    postgresPassword: env.POSTGRES_PASSWORD,
    kafkaBrokers: env.KAFKA_BROKERS,
}));

export const Config = loadConfig(envSchema);
