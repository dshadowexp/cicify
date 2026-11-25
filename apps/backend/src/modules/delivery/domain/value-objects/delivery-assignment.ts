import { AssignmentVersion } from "./assignment-version.js";

export interface DeliveryAssignmentProps {
    driverId: string;
    version: AssignmentVersion;
    assignedAt: Date;
}

export class DeliveryAssignment {
    private constructor(
        public readonly driverId: string,
        public readonly version: AssignmentVersion,
        public readonly assignedAt: Date,
    ) {}

    static create(props: DeliveryAssignmentProps): DeliveryAssignment {
        if (!props.driverId.trim()) {
            throw new Error("driverId is required");
        }

        return new DeliveryAssignment(
            props.driverId,
            props.version,
            props.assignedAt,
        );
    }
}