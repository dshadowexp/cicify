export const OfferStatus = {
    PENDING: "PENDING",
    ACCEPTING: "ACCEPTING",
    ACCEPTED: "ACCEPTED",
    REJECTED: "REJECTED",
    EXPIRED: "EXPIRED",
    FAILED: "FAILED",
} as const;

export type OfferStatus = (typeof OfferStatus)[keyof typeof OfferStatus];

