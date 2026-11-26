import type {
    CreateIdentitySessionInput,
    IdentitySession,
    IdentityVerificationProvider,
} from "../../application/ports/identity-verification-provider.ts";

interface VeriffClientConfig {
    baseUrl: string;
    apiKey: string;
}

interface VeriffCreateSessionResponse {
    status: string;
    verification?: {
        id?: string;
        url?: string;
        status?: string;
    };
}

export class VeriffClient implements IdentityVerificationProvider {
    constructor(private readonly config: VeriffClientConfig) {
        if (!config.baseUrl || !config.apiKey) {
            throw new Error("Veriff configuration is missing");
        }
    }

    async createSession(
        input: CreateIdentitySessionInput
    ): Promise<IdentitySession> {
        const response = await fetch(
            `${this.config.baseUrl.replace(/\/$/, "")}/v1/sessions`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-AUTH-CLIENT": this.config.apiKey,
                },
                body: JSON.stringify({
                    verification: {
                        vendorData: input.driverId,
                        endUserId: input.driverId,
                        callback: input.callbackUrl,
                    },
                }),
                signal: AbortSignal.timeout(15_000),
            }
        );

        if (!response.ok) {
            const errorBody = await response.text();

            throw new Error(
                `Veriff session creation failed (${response.status}): ${errorBody}`
            );
        }

        const data =
            await response.json() as VeriffCreateSessionResponse;

        const sessionId = data.verification?.id;
        const verificationUrl = data.verification?.url;

        if (
            data.status !== "success" ||
            !sessionId ||
            !verificationUrl
        ) {
            throw new Error("Invalid response from Veriff");
        }

        return {
            provider: "VERIFF",
            sessionId,
            verificationUrl,
        };
    }
}