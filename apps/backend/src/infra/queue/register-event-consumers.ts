import type { EventConsumerRegistry } from "@infra/events/event-consumer-registry.ts";
import { QUEUE_NAMES } from "./queue-names.ts";


export function registerEventConsumers(
  registry: EventConsumerRegistry,
): void {
    registry.register({
        name: "deliver-driver-offer",
        eventType: "dispatch.offer_created",
        queueName: QUEUE_NAMES.notifications,
        jobName: "deliver-driver-offer",
    });

    registry.register({
        name: "schedule-driver-offer-expiration",
        eventType: "dispatch.offer_created",
        queueName: QUEUE_NAMES.dispatch,
        jobName: "schedule-offer-expiration",
    });

    registry.register({
        name: "schedule-dispatch-retry",
        eventType: "dispatch.retry_requested",
        queueName: QUEUE_NAMES.dispatch,
        jobName: "schedule-dispatch-retry",
    });

    registry.register({
        name: "notify-driver-assigned",
        eventType: "delivery.driver_assigned",
        queueName: QUEUE_NAMES.notifications,
        jobName: "notify-driver-assigned",
    });

    registry.register({
        name: "update-order-after-assignment",
        eventType: "delivery.driver_assigned",
        queueName: QUEUE_NAMES.orders,
        jobName: "update-order-after-assignment",
    });
}