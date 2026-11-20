import { createClient, type RedisClientType } from "redis";
import { Config } from "../../config/index.ts";

export function createRedisClient(): RedisClientType {
    const client = createClient({
        username: Config.redisUsername,
        password: Config.redisPassword,
        socket: {
            host: Config.redisHost,
            port: Config.redisPort
        }
    });

    client.on("error", (error) => {
        console.error("Redis client error", error)
    });

    return client;
}

export async function closeRedisClient(client: RedisClientType): Promise<void> {
    if (client.isOpen) {
        await client.close();
    }
}