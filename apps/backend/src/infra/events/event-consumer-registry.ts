import type { QueueName } from "@infra/queue/queue-names.ts";

export interface EventConsumerDefinition {
    name: string;
    eventType: string;
    queueName: QueueName;
    jobName: string;
}

export class EventConsumerRegistry {
    private readonly consumers: EventConsumerDefinition[] = [];

    register(consumer: EventConsumerDefinition): void {
        const duplicate = this.consumers.some(
            (existing) =>
                existing.name === consumer.name &&
                existing.eventType === consumer.eventType,
        );

        if (duplicate) {
            throw new Error(
                `Duplicate event consumer: ${consumer.name}`,
            );
        }

        this.consumers.push(consumer);
    }

    findByEventType(
        eventType: string,
    ): EventConsumerDefinition[] {
        return this.consumers.filter(
        (consumer) => consumer.eventType === eventType,
        );
    }
}