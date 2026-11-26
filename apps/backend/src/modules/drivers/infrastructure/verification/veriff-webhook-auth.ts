import {
    createHmac,
    timingSafeEqual,
} from "node:crypto";

interface VeriffWebhookAuthConfig {
    apiKey: string;
    sharedSecret: string;
}

export class VeriffWebhookAuth {
    constructor(
        private readonly config: VeriffWebhookAuthConfig
    ) {}

    verify(
        rawBody: Buffer,
        headers: {
            authClient?: string;
            signature?: string;
        }
    ): boolean {
        if (
            !headers.authClient ||
            !headers.signature
        ) {
            return false;
        }

        if (headers.authClient !== this.config.apiKey) {
            return false;
        }

        if (!/^[a-f0-9]{64}$/i.test(headers.signature)) {
            return false;
        }

        const expected = createHmac(
            "sha256",
            this.config.sharedSecret
        )
            .update(rawBody)
            .digest();

        const received = Buffer.from(
            headers.signature,
            "hex"
        );

        return (
            received.length === expected.length &&
            timingSafeEqual(received, expected)
        );
    }
}