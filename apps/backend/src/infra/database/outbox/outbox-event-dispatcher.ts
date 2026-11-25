import type {
    OutboxEvent,
    OutboxEventHandler,
} from "./outbox-event.js";

export class OutboxEventDispatcher {
    private readonly handlers = new Map<
        string,
        OutboxEventHandler[]
    >();

    register(
        eventType: string,
        handler: OutboxEventHandler,
    ): void {
        const registered = this.handlers.get(eventType) ?? [];

        registered.push(handler);

        this.handlers.set(eventType, registered);
    }

    async dispatch(event: OutboxEvent): Promise<void> {
        const handlers = this.handlers.get(event.type) ?? [];

        if (handlers.length === 0) {
            throw new Error(
                `No handler registered for outbox event ${event.type}`,
            );
        }

        // Sequential execution makes handler order deterministic.
        for (const handler of handlers) {
            await handler.handle(event);
        }
    }
}