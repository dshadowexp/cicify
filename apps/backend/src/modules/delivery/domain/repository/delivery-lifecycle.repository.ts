import type { Delivery } from "../../domain/entities/delivery.js";
import type { DeliveryDomainEvent } from "../events.ts";

interface LifecycleCommand {
    commandType: string;
    deliveryId: string;
    expectedRevision: number;
    idempotencyKey: string;
    requestHash: string;
}

export interface UnassignDriverCommand extends LifecycleCommand {
}

export interface ReassignDriverCommand extends LifecycleCommand {
    newDriverId: string;
}

export interface PickupDeliveryCommand extends LifecycleCommand {
}

export interface CompleteDeliveryCommand extends LifecycleCommand {
}

export interface CancelDeliveryCommand extends LifecycleCommand {
}

export interface DeliveryLifecycleResult {
    delivery: Delivery;
    events: DeliveryDomainEvent[];
    replayed: boolean;
}

export interface DeliveryLifecycleRepository {
    unassignDriver(
        command: UnassignDriverCommand,
    ): Promise<DeliveryLifecycleResult>;

    reassignDriver(
        command: ReassignDriverCommand,
    ): Promise<DeliveryLifecycleResult>;

    pickup(
        command: PickupDeliveryCommand,
    ): Promise<DeliveryLifecycleResult>;

    complete(
        command: CompleteDeliveryCommand,
    ): Promise<DeliveryLifecycleResult>;

    cancel(
        command: CancelDeliveryCommand,
    ): Promise<DeliveryLifecycleResult>;
}
