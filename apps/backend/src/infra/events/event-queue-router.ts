import type { JobQueue } from "@infra/queue/job-queue.ts";
import type { EventConsumerRegistry } from "./event-consumer-registry.js";
import type { DomainEvent } from "./domain-event.ts";

export class EventQueueRouter {
    constructor(
        private readonly registry: EventConsumerRegistry,
        private readonly queue: JobQueue,
    ) {}

    async route(event: DomainEvent): Promise<void> {
        const consumers = this.registry.findByEventType(event.type);

        await Promise.all(
            consumers.map((consumer) =>
                this.queue.add(
                    consumer.queueName,
                    consumer.jobName,
                    {
                        event,
                        consumer: consumer.name,
                    },
                    {
                        jobId: `event-${event.id}-${consumer.name}`,
                        attempts: 5,
                        backoff: {
                            type: "exponential",
                            delay: 1_000,
                        },
                    },
                ),
            ),
        );
    }
}