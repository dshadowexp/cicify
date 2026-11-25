export interface DriverCandidateProps {
    driverId: string;
    distanceMeters: number;
    estimatedArrivalSeconds: number;
    rating: number;
    completedDeliveries: number;
    acceptanceRate: number;
    lastLocationAt: Date;
}

export class DriverCandidate {
    private constructor(
        public readonly driverId: string,
        public readonly distanceMeters: number,
        public readonly estimatedArrivalSeconds: number,
        public readonly rating: number,
        public readonly completedDeliveries: number,
        public readonly acceptanceRate: number,
        public readonly lastLocationAt: Date,
    ) {}

    static create(props: DriverCandidateProps): DriverCandidate {
        if (!props.driverId.trim()) {
            throw new Error("driverId is required");
        }

        if (
            !Number.isFinite(props.distanceMeters) ||
            props.distanceMeters < 0
        ) {
            throw new Error("Invalid candidate distance");
        }

        if (
            !Number.isFinite(props.estimatedArrivalSeconds) ||
            props.estimatedArrivalSeconds < 0
        ) {
            throw new Error("Invalid estimated arrival time");
        }

        if (props.rating < 0 || props.rating > 5) {
            throw new Error("Rating must be between 0 and 5");
        }

        if (
            props.acceptanceRate < 0 ||
            props.acceptanceRate > 1
        ) {
            throw new Error("Acceptance rate must be between 0 and 1");
        }

        if (
            !Number.isSafeInteger(props.completedDeliveries) ||
            props.completedDeliveries < 0
        ) {
            throw new Error("Invalid completed delivery count");
        }

        return new DriverCandidate(
            props.driverId,
            props.distanceMeters,
            props.estimatedArrivalSeconds,
            props.rating,
            props.completedDeliveries,
            props.acceptanceRate,
            props.lastLocationAt,
        );
    }
}