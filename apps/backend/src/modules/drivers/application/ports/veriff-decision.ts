export type DriverVerificationDecision =
    | "APPROVED"
    | "DECLINED"
    | "RESUBMISSION_REQUIRED"
    | "EXPIRED"
    | "ABANDONED"
    | "REVIEW";

export interface VeriffDecision {
    sessionId: string;
    status: DriverVerificationDecision;
    code: number;
    reason: string | null;
    decisionAt: Date | null;

    document: {
        country: string | null;
        validUntil: string | null;
    };

    licenseClasses: string[];
}