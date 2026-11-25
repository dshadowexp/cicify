import type { DispatchStatus } from "../value-objects/dispatch-status.js";

export interface DispatchSessionProps {
    id: string;
    deliveryId: string;
    status: DispatchStatus;
    attempt: number;
    maxAttempts: number;
    winnerOfferId: string | null;
    createdAt: Date;
    updatedAt: Date;
    revision: number;
}

export class DispatchSession {
    private constructor(
        private readonly props: DispatchSessionProps,
    ) {}

    static create(input: {
        id: string;
        deliveryId: string;
        maxAttempts: number;
        now: Date;
    }): DispatchSession {
        if (input.maxAttempts < 1) {
            throw new Error("maxAttempts must be positive");
        }

        return new DispatchSession({
            id: input.id,
            deliveryId: input.deliveryId,
            status: "SEARCHING",
            attempt: 0,
            maxAttempts: input.maxAttempts,
            winnerOfferId: null,
            createdAt: input.now,
            updatedAt: input.now,
            revision: 0,
        });
    }

    static reconstitute(props: DispatchSessionProps): DispatchSession {
        return new DispatchSession({ ...props });
    }

    get id(): string {
        return this.props.id;
    }

    get deliveryId(): string {
        return this.props.deliveryId;
    }

    get status(): DispatchStatus {
        return this.props.status;
    }

    get attempt(): number {
        return this.props.attempt;
    }

    get maxAttempts(): number {
        return this.props.maxAttempts;
    }

    get winnerOfferId(): string | null {
        return this.props.winnerOfferId;
    }

    get revision(): number {
        return this.props.revision;
    }

    get createdAt(): Date {
        return this.props.createdAt;
    }

    get updatedAt(): Date {
        return this.props.updatedAt;
    }

    recordOffer(now: Date): void {
        if (
            this.props.status !== "SEARCHING" &&
            this.props.status !== "OFFERED"
        ) {
            throw new Error("Dispatch session cannot create another offer");
        }

        if (this.props.attempt >= this.props.maxAttempts) {
            this.props.status = "EXHAUSTED";
            this.touch(now);
            return;
        }

        this.props.attempt++;
        this.props.status = "OFFERED";
        this.touch(now);
    }

    claimWinner(offerId: string, now: Date): void {
        if (this.props.status !== "OFFERED") {
            throw new Error("Dispatch session is not accepting offers");
        }

        if (this.props.winnerOfferId !== null) {
            throw new Error("Dispatch session already has a winner");
        }

        this.props.winnerOfferId = offerId;
        this.props.status = "ACCEPTING";
        this.touch(now);
    }

    confirmAssignment(now: Date): void {
        if (this.props.status !== "ACCEPTING") {
            throw new Error("Dispatch session is not awaiting assignment");
        }

        this.props.status = "ASSIGNED";
        this.touch(now);
    }

    releaseFailedWinner(now: Date): void {
        if (this.props.status !== "ACCEPTING") {
            throw new Error("Dispatch session is not accepting");
        }

        this.props.winnerOfferId = null;

        this.props.status = this.props.attempt >= this.props.maxAttempts
            ? "EXHAUSTED"
            : "SEARCHING";

        this.touch(now);
    }

    cancel(now: Date): void {
        if (
            this.props.status === "ASSIGNED" ||
            this.props.status === "CANCELLED"
        ) {
            throw new Error("Dispatch session cannot be cancelled");
        }

        this.props.status = "CANCELLED";
        this.touch(now);
    }

    private touch(now: Date): void {
        this.props.updatedAt = now;
        this.props.revision++;
    }
}