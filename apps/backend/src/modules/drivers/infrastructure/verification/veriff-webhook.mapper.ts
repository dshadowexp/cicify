import type {
    DriverVerificationDecision,
    VeriffDecision,
} from "../../application/ports/veriff-decision.ts";

interface VeriffWebhookPayload {
    status?: string;

    verification?: {
        id?: string;
        status?: string;
        code?: number;
        reason?: string | null;
        decisionTime?: string | null;

        document?: {
            country?: string | null;
            validUntil?: string | null;
        };

        additionalVerifiedData?: {
            driversLicenseCategory?: Record<string, boolean>;
        };
    };
}

function mapStatus(
    status: string,
    code: number
): DriverVerificationDecision {
    if (code === 9001 || status === "approved") {
        return "APPROVED";
    }

    if (code === 9102 || status === "declined") {
        return "DECLINED";
    }

    if (
        code === 9103 ||
        status === "resubmission_requested"
    ) {
        return "RESUBMISSION_REQUIRED";
    }

    if (code === 9104 || status === "expired") {
        return "EXPIRED";
    }

    if (code === 9121 || status === "abandoned") {
        return "ABANDONED";
    }

    if (status === "review") {
        return "REVIEW";
    }

    throw new Error(
        `Unsupported Veriff decision: ${status} (${code})`
    );
}

export function mapVeriffWebhook(
    payload: VeriffWebhookPayload
): VeriffDecision {
    const verification = payload.verification;

    if (
        payload.status !== "success" ||
        !verification?.id ||
        !verification.status ||
        typeof verification.code !== "number"
    ) {
        throw new Error("Invalid Veriff decision payload");
    }

    const categories =
        verification.additionalVerifiedData
            ?.driversLicenseCategory ?? {};

    return {
        sessionId: verification.id,

        status: mapStatus(
            verification.status,
            verification.code
        ),

        code: verification.code,
        reason: verification.reason ?? null,

        decisionAt: verification.decisionTime
            ? new Date(verification.decisionTime)
            : null,

        document: {
            country: verification.document?.country ?? null,
            validUntil: verification.document?.validUntil ?? null,
        },

        licenseClasses: Object.entries(categories)
            .filter(([, valid]) => valid)
            .map(([licenseClass]) => licenseClass),
    };
}