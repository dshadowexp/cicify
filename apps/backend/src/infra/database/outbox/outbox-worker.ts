import { randomUUID } from "node:crypto";
import { OutboxEventDispatcher } from "./outbox-event-dispatcher.js";
import type { OutboxRepository } from "./outbox-event.ts";

export interface OutboxWorkerOptions {
    batchSize: number;
    pollIntervalMs: number;
    maxAttempts: number;
    baseRetryDelaySeconds: number;
    maxRetryDelaySeconds: number;
}

const DEFAULT_OPTIONS: OutboxWorkerOptions = {
    batchSize: 50,
    pollIntervalMs: 500,
    maxAttempts: 12,
    baseRetryDelaySeconds: 2,
    maxRetryDelaySeconds: 300,
};

export class OutboxWorker {
    private running = false;

    constructor(
        private readonly repository: OutboxRepository,
        private readonly dispatcher: OutboxEventDispatcher,
        private readonly options: OutboxWorkerOptions =
            DEFAULT_OPTIONS,
    ) {}

    async run(signal: AbortSignal): Promise<void> {
        if (this.running) {
            throw new Error("Outbox worker is already running");
        }

        this.running = true;

        try {
            while (!signal.aborted) {
                const lockToken = randomUUID();

                const events = await this.repository.claimBatch(
                    this.options.batchSize,
                    lockToken,
                );

                if (events.length === 0) {
                    await this.delay(
                        this.options.pollIntervalMs,
                        signal,
                    );

                    continue;
                }

                for (const event of events) {
                    if (signal.aborted) break;

                    try {
                        await this.dispatcher.dispatch(event);

                        await this.repository.markProcessed(
                            event.id,
                            lockToken,
                        );
                    } catch (error) {
                        const delaySeconds = this.getRetryDelay(
                            event.attempts,
                        );

                        await this.repository.markFailed({
                            eventId: event.id,
                            lockToken,
                            error: this.getErrorMessage(error),
                            delayMs: delaySeconds,
                            maxAttempts: this.options.maxAttempts
                        });
                    }
                }
            }
        } finally {
            this.running = false;
        }
    }

    private getRetryDelay(attempt: number): number {
        const exponential =
            this.options.baseRetryDelaySeconds *
            Math.pow(2, Math.max(0, attempt - 1));

        const jitter = 0.8 + Math.random() * 0.4;

        return Math.min(
            this.options.maxRetryDelaySeconds,
            Math.ceil(exponential * jitter),
        );
    }

    private getErrorMessage(error: unknown): string {
        return error instanceof Error
            ? error.stack ?? error.message
            : String(error);
    }

    private delay(
        milliseconds: number,
        signal: AbortSignal,
    ): Promise<void> {
        return new Promise((resolve) => {
            if (signal.aborted) {
                resolve();
                return;
            }

            const timer = setTimeout(done, milliseconds);

            function done() {
                clearTimeout(timer);
                signal.removeEventListener("abort", done);
                resolve();
            }

            signal.addEventListener("abort", done, {
                once: true,
            });
        });
    }
}