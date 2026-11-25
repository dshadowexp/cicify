import type { DomainEvent } from "./domain-event.js";
import type { EventHandler } from "./event-handler.js";

export interface EventBus {
    subscribe<TPayload>(
        eventType: string,
        handler: EventHandler<TPayload>,
    ): void;

    publish<TPayload>(event: DomainEvent<TPayload>): Promise<void>;
}

export class InProcessEventBus implements EventBus {
    private readonly handlers = new Map<string, Set<EventHandler<unknown>>>();

    subscribe<TPayload>(
        eventType: string,
        handler: EventHandler<TPayload>,
    ): void {
        const handlers = this.handlers.get(eventType) ?? new Set();

        handlers.add(handler as EventHandler<unknown>);
        this.handlers.set(eventType, handlers);
    }

    async publish<TPayload>(
        event: DomainEvent<TPayload>,
    ): Promise<void> {
        const handlers = this.handlers.get(event.type);

        if (!handlers?.size) return;

        await Promise.all(
            [...handlers].map((handler) =>
                handler.handle(event),
            ),
        );
    }
}