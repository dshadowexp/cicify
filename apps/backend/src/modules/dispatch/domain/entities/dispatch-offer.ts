import type { OfferStatus } from "../value-objects/offer-status.js";

export interface DispatchOfferProps {
    id: string;
    dispatchSessionId: string;
    deliveryId: string;
    driverId: string;
    status: OfferStatus;
    offeredAt: Date;
    expiresAt: Date;
    respondedAt: Date | null;
}

export class DispatchOffer {
    private constructor(
        private readonly props: DispatchOfferProps,
    ) {}

    static create(input: {
        id: string;
        dispatchSessionId: string;
        deliveryId: string;
        driverId: string;
        offeredAt: Date;
        expiresAt: Date;
    }): DispatchOffer {
        if (input.expiresAt <= input.offeredAt) {
            throw new Error("Offer expiration must follow offer creation");
        }

        return new DispatchOffer({
            ...input,
            status: "PENDING",
            respondedAt: null,
        });
    }

    static reconstitute(
        props: DispatchOfferProps,
    ): DispatchOffer {
        return new DispatchOffer({ ...props });
    }

    get id(): string {
        return this.props.id;
    }

    get dispatchSessionId(): string {
        return this.props.dispatchSessionId;
    }

    get deliveryId(): string {
        return this.props.deliveryId;
    }

    get driverId(): string {
        return this.props.driverId;
    }

    get status(): OfferStatus {
        return this.props.status;
    }

    get offeredAt(): Date {
        return this.props.offeredAt;
    }

    get expiresAt(): Date {
        return this.props.expiresAt;
    }

    get respondedAt(): Date | null {
        return this.props.respondedAt;
    }

    accept(at: Date): void {
        this.assertPending(at);
        this.props.status = "ACCEPTING";
        this.props.respondedAt = at;
    }

    confirmAccepted(): void {
        if (this.props.status !== "ACCEPTING") {
            throw new Error("Offer is not awaiting assignment confirmation");
        }

        this.props.status = "ACCEPTED";
    }

    reject(at: Date): void {
        this.assertPending(at);
        this.props.status = "REJECTED";
        this.props.respondedAt = at;
    }

    expire(at: Date): void {
        this.assertPending(at);

        if (at < this.props.expiresAt) {
            throw new Error("Offer has not expired");
        }

        this.props.status = "EXPIRED";
        this.props.respondedAt = at;
    }

    fail(): void {
        if (this.props.status !== "ACCEPTING") {
            throw new Error("Only an accepting offer can fail");
        }

        this.props.status = "FAILED";
    }

    private assertPending(at: Date): void {
        if (this.props.status !== "PENDING") {
            throw new Error("Offer is no longer pending");
        }

        if (at >= this.props.expiresAt) {
            throw new Error("Offer has expired");
        }
    }
}