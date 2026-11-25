import { AssignmentConflictError, InvalidDeliveryStateError } from "../errors.ts";
import { AssignmentVersion } from "../value-objects/assignment-version.ts";
import { DeliveryAssignment } from "../value-objects/delivery-assignment.ts";
import { DeliveryStatus } from "../value-objects/delivery-status.ts";
import type { 
    DeliveryCancelledEvent, 
    DeliveryCompletedEvent, 
    DeliveryDriverAssignedEvent, 
    DeliveryDriverReassignedEvent, 
    DeliveryDriverUnassignedEvent, 
    DeliveryPickedUpEvent 
} from "../events.ts";

export interface DeliveryProps {
    id: string;
    orderId: string;
    status: DeliveryStatus;
    assignment: DeliveryAssignment | null;
    assignmentVersion: AssignmentVersion;
    revision: number;
    createdAt: Date;
    updatedAt: Date;
}

export class Delivery {
    private constructor(
        private readonly props: DeliveryProps,
    ) {}

    static create(input: {
        id: string;
        orderId: string;
        createdAt?: Date;
    }): Delivery {
        if (!input.id.trim()) {
            throw new Error("Delivery ID is required");
        }

        if (!input.orderId.trim()) {
            throw new Error("Order ID is required");
        }

        const now = input.createdAt ?? new Date();

        return new Delivery({
            id: input.id,
            orderId: input.orderId,
            status: DeliveryStatus.PENDING,
            assignment: null,
            assignmentVersion: AssignmentVersion.create(0),
            revision: 0,
            createdAt: now,
            updatedAt: now,
        });
    }

    static reconstitute(props: DeliveryProps): Delivery {
        if (
            props.status === DeliveryStatus.ASSIGNED ||
            props.status === DeliveryStatus.IN_TRANSIT
        ) {
            if (!props.assignment) {
                throw new Error("Assigned delivery must have an assignment");
            }

            if (!props.assignment.version.equals(props.assignmentVersion)) {
                throw new Error("Assignment version does not match delivery version");
            }

            if (!Number.isSafeInteger(props.revision) || props.revision < 0) {
                throw new Error("Invalid delivery revision");
            }
        } else if (props.assignment !== null) {
            throw new Error("Unassigned delivery cannot have an active assignment");
        }

        return new Delivery(props);
    }

    get id(): string {
        return this.props.id;
    }

    get orderId(): string {
        return this.props.orderId;
    }

    get status(): DeliveryStatus {
        return this.props.status;
    }

    get assignment(): DeliveryAssignment | null {
        return this.props.assignment;
    }

    get driverId(): string | null {
        return this.props.assignment?.driverId ?? null;
    }

    get assignmentVersion(): number {
        return this.props.assignmentVersion.value;
    }

    get revision(): number {
        return this.props.revision;
    }

    get createdAt(): Date {
        return new Date(this.props.createdAt);
    }

    get updatedAt(): Date {
        return new Date(this.props.updatedAt);
    }

    assignDriver(driverId: string, assignedAt = new Date()): DeliveryDriverAssignedEvent {
        if (this.props.status !== DeliveryStatus.PENDING) {
            throw new InvalidDeliveryStateError("Only pending deliveries can receive a driver assignment");
        }

        if (!driverId.trim()) {
            throw new AssignmentConflictError("Driver ID is required");
        }

        const version = this.props.assignmentVersion.next();

        this.props.assignment = DeliveryAssignment.create({
            driverId,
            version,
            assignedAt,
        });

        this.props.assignmentVersion = version;
        this.props.status = DeliveryStatus.ASSIGNED;
        this.touch(assignedAt);

        return {
            type: "delivery.driver_assigned",
            deliveryId: this.props.id,
            driverId,
            assignmentVersion: version.value,
            occurredAt: assignedAt,
        };
    }

    unassignDriver(unassignedAt = new Date()): DeliveryDriverUnassignedEvent {
        if (this.props.status !== DeliveryStatus.ASSIGNED) {
            throw new InvalidDeliveryStateError("Only assigned deliveries can be unassigned");
        }

        const assignment = this.props.assignment;

        if (!assignment) {
            throw new AssignmentConflictError("Delivery has no active driver assignment");
        }

        const previousAssignmentVersion = this.props.assignmentVersion.value;

        const version = this.props.assignmentVersion.next();

        this.props.assignment = null;
        this.props.assignmentVersion = version;
        this.props.status = DeliveryStatus.PENDING;
        this.touch(unassignedAt);

        return {
            type: "delivery.driver_unassigned",
            deliveryId: this.props.id,
            previousDriverId: assignment.driverId,
            previousAssignmentVersion,
            assignmentVersion: version.value,
            occurredAt: unassignedAt,
        };
    }

    reassignDriver(newDriverId: string, reassignedAt = new Date()): DeliveryDriverReassignedEvent {
        if (this.props.status !== DeliveryStatus.ASSIGNED) {
            throw new InvalidDeliveryStateError(
                "Only assigned deliveries can be reassigned",
            );
        }

        const previousAssignment = this.props.assignment;

        if (!previousAssignment) {
            throw new AssignmentConflictError(
                "Delivery has no active driver assignment",
            );
        }

        if (!newDriverId.trim()) {
            throw new AssignmentConflictError(
                "New driver ID is required",
            );
        }

        if (previousAssignment.driverId === newDriverId) {
            throw new AssignmentConflictError(
                "New driver must differ from the current driver",
            );
        }

        const previousAssignmentVersion = this.props.assignmentVersion.value;

        const version = this.props.assignmentVersion.next();

        this.props.assignment = DeliveryAssignment.create({
            driverId: newDriverId,
            version,
            assignedAt: reassignedAt,
        });

        this.props.assignmentVersion = version;
        this.touch(reassignedAt);

        return {
            type: "delivery.driver_reassigned",
            deliveryId: this.props.id,
            previousDriverId: previousAssignment.driverId,
            newDriverId,
            assignmentVersion: version.value,
            previousAssignmentVersion,
            occurredAt: reassignedAt,
        };
    }

    pickup(pickedUpAt = new Date()): DeliveryPickedUpEvent {
        if (this.props.status !== DeliveryStatus.ASSIGNED) {
            throw new InvalidDeliveryStateError(
                "Only assigned deliveries can be picked up",
            );
        }

        const assignment = this.props.assignment;

        if (!assignment) {
            throw new AssignmentConflictError(
                "Cannot pick up delivery without an assigned driver",
            );
        }

        this.props.status = DeliveryStatus.IN_TRANSIT;
        this.touch(pickedUpAt);

        return {
            type: "delivery.picked_up",
            deliveryId: this.props.id,
            driverId: assignment.driverId,
            occurredAt: pickedUpAt,
        };
    }

    complete(completedAt = new Date()): DeliveryCompletedEvent {
        if (this.props.status !== DeliveryStatus.IN_TRANSIT) {
            throw new InvalidDeliveryStateError(
                "Only in-transit deliveries can be completed",
            );
        }

        const assignment = this.props.assignment;

        if (!assignment) {
            throw new AssignmentConflictError(
                "Cannot complete delivery without an assigned driver",
            );
        }

        const previousAssignmentVersion =
            this.props.assignmentVersion.value;

        const version = this.props.assignmentVersion.next();

        this.props.status = DeliveryStatus.COMPLETED;
        this.props.assignment = null;
        this.props.assignmentVersion = version;

        this.touch(completedAt);

        return {
            type: "delivery.completed",
            deliveryId: this.props.id,
            driverId: assignment.driverId,
            previousAssignmentVersion,
            assignmentVersion: version.value,
            occurredAt: completedAt,
        };
    }

    cancel(cancelledAt = new Date()): DeliveryCancelledEvent {
        if (
            this.props.status !== DeliveryStatus.PENDING &&
            this.props.status !== DeliveryStatus.ASSIGNED
        ) {
            throw new InvalidDeliveryStateError(
                "Only pending or assigned deliveries can be cancelled",
            );
        }

        const previousStatus = this.props.status;
        const previousDriverId = this.props.assignment?.driverId ?? null;
        const previousAssignmentVersion =
            this.props.assignmentVersion.value;

        const version = this.props.assignmentVersion.next();

        this.props.status = DeliveryStatus.CANCELLED;
        this.props.assignment = null;
        this.props.assignmentVersion = version;

        this.touch(cancelledAt);

        return {
            type: "delivery.cancelled",
            deliveryId: this.props.id,
            previousStatus,
            previousDriverId,
            previousAssignmentVersion,
            assignmentVersion: version.value,
            occurredAt: cancelledAt,
        };
    }

    private touch(at: Date): void {
        this.props.updatedAt = at;
        this.props.revision++;
    }
}