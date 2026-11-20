import type { RedisClientType } from "redis";

export class RedisPubSubService {
    readonly command: RedisClientType;
    readonly subscriber: RedisClientType;

    private connectPromise?: Promise<void> | undefined;

    constructor(client: RedisClientType) {
        this.command = client;
        this.subscriber = this.command.duplicate();

        this.subscriber.on("error", (error) => {
            console.error("Redis subscriber client error", error);
        });
    }

    connectSubscriber(): Promise<void> {
        if (this.connectPromise) {
            return this.connectPromise;
        }

        const connecting = Promise.all(
            [this.subscriber].map(async (client) => {
                if (!client.isOpen) {
                    await client.connect();
                }
            }),
        ).then(() => undefined);

        this.connectPromise = connecting.catch((error: unknown) => {
            this.connectPromise = undefined;
            throw error;
        });

        return this.connectPromise;
    }

    publish(channel: string, message: string): Promise<number> {
        return this.command.publish(channel, message);
    }

    subscribe(channel: string, handler: (message: string, channel: string) => void): Promise<void> {
        return this.subscriber.subscribe(channel, handler);
    }

    unsubscribe(channel: string): Promise<void> {
        return this.subscriber.unsubscribe(channel);
    }

    async close(): Promise<void> {
        await Promise.all(
            [this.subscriber].map((client) =>
                client.isOpen ? client.close() : Promise.resolve(),
            ),
        );

        this.connectPromise = undefined;
    }
}