import { createClient, type RedisClientType } from "redis";

export function createRedisClient(): RedisClientType {
    const client = createClient({
        username: 'default',
        password: 'BZUztq6UVzWZ1SNyBH9S9PxKE8MyKlVB',
        socket: {
            host: 'redis-19992.crce219.us-east-1-4.ec2.cloud.redislabs.com',
            port: 19992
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