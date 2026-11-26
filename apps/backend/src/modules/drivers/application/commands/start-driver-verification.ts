import type {
    IdentityVerificationProvider,
} from "../ports/identity-verification-provider.ts";

export interface CreatePendingVerification {
    driverId: string;
    provider: "VERIFF";
    providerSessionId: string;
}

export interface DriverVerificationRepository {
    createPending(
        input: CreatePendingVerification
    ): Promise<void>;
}

interface StartDriverVerificationDeps {
    provider: IdentityVerificationProvider;
    verificationRepo: DriverVerificationRepository;
    callbackUrl: string;
}

interface StartDriverVerificationInput {
    driverId: string;
    country: "CA" | "GH";
}

export class StartDriverVerification {
    constructor(
        private readonly deps: StartDriverVerificationDeps
    ) {}

    async execute(input: StartDriverVerificationInput) {
        const session = await this.deps.provider.createSession({
            driverId: input.driverId,
            country: input.country,
            callbackUrl: this.deps.callbackUrl,
        });

        await this.deps.verificationRepo.createPending({
            driverId: input.driverId,
            provider: session.provider,
            providerSessionId: session.sessionId,
        });

        return {
            sessionId: session.sessionId,
            verificationUrl: session.verificationUrl,
        };
    }
}