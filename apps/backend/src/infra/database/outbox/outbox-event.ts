import type { DomainEvent } from "@infra/events/index.ts";

export interface OutboxEvent extends DomainEvent {
    attempts: number;
    eventSequence: string
}

export interface OutboxEventHandler {
    handle(event: OutboxEvent): Promise<void>;
}

export interface OutboxRepository {
    claimBatch(
        limit: number,
        lockToken: string,
    ): Promise<OutboxEvent[]>;

    markProcessed(
        eventId: string,
        lockToken: string,
    ): Promise<void>;

    markFailed(input: {
        eventId: string;
        lockToken: string;
        error: string;
        delayMs: number;
        maxAttempts: number;
    }): Promise<void>;
}