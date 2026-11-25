import type { Delivery } from "../entities/delivery.ts";
import type { DeliveryDomainEvent } from "../events.ts";

export interface DeliveryRepository {
    create(delivery: Delivery): Promise<void>;

    findById(deliveryId: string): Promise<Delivery | null>;

    save(
        delivery: Delivery,
        expectedRevision: number,
        events: DeliveryDomainEvent[],
    ): Promise<void>;
}