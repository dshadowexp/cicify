import type { DeliveryStatus } from "./value-objects/delivery-status.ts";

export interface DeliveryDriverAssignedEvent {
    type: "delivery.driver_assigned";
    deliveryId: string;
    driverId: string;
    assignmentVersion: number;
    occurredAt: Date;
}

export interface DeliveryDriverUnassignedEvent {
    type: "delivery.driver_unassigned";
    deliveryId: string;
    previousDriverId: string;
    previousAssignmentVersion: number;
    assignmentVersion: number;
    occurredAt: Date;
}

export interface DeliveryDriverReassignedEvent {
    type: "delivery.driver_reassigned";
    deliveryId: string;
    previousDriverId: string;
    previousAssignmentVersion: number;
    newDriverId: string;
    assignmentVersion: number;
    occurredAt: Date;
}

export interface DeliveryPickedUpEvent {
    type: "delivery.picked_up";
    deliveryId: string;
    driverId: string;
    occurredAt: Date;
}

export interface DeliveryCompletedEvent {
    type: "delivery.completed";
    deliveryId: string;
    driverId: string;
    previousAssignmentVersion: number;
    assignmentVersion: number;
    occurredAt: Date;
}

export interface DeliveryCancelledEvent {
    type: "delivery.cancelled";
    deliveryId: string;
    previousStatus: DeliveryStatus;
    previousDriverId: string | null;
    previousAssignmentVersion: number;
    assignmentVersion: number;
    occurredAt: Date;
}

export type DeliveryDomainEvent =
    | DeliveryDriverAssignedEvent
    | DeliveryDriverUnassignedEvent
    | DeliveryDriverReassignedEvent
    | DeliveryPickedUpEvent
    | DeliveryCompletedEvent
    | DeliveryCancelledEvent;