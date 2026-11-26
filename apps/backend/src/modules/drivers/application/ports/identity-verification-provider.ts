export interface CreateIdentitySessionInput {
    driverId: string;
    country: "CA" | "GH";
    callbackUrl?: string;
}

export interface IdentitySession {
    provider: "VERIFF";
    sessionId: string;
    verificationUrl: string;
}

export interface IdentityVerificationProvider {
    createSession(
        input: CreateIdentitySessionInput
    ): Promise<IdentitySession>;
}