import type { VeriffWebhookAuth } from "./veriff-webhook-auth.ts";

import type { ProcessVeriffWebhook } from "../../application/commands/process-veriff-webhook.ts";
import { mapVeriffWebhook } from "./veriff-webhook.mapper.ts";

interface WebhookHeaders {
    authClient?: string;
    signature?: string;
}

export class VeriffWebhookHandler {
    constructor(
        private readonly auth: VeriffWebhookAuth,
        private readonly processor: ProcessVeriffWebhook
    ) {}

    async handle(
        rawBody: Buffer,
        headers: WebhookHeaders
    ): Promise<void> {
        if (!this.auth.verify(rawBody, headers)) {
            throw new Error("Invalid Veriff webhook signature");
        }

        const payload: unknown = JSON.parse(rawBody.toString("utf8"));

        if (!payload || typeof payload !== "object") {
            throw new Error("Invalid Veriff webhook body");
        }

        const decision = mapVeriffWebhook(
            payload as Parameters<typeof mapVeriffWebhook>[0]
        );

        await this.processor.execute(decision);
    }
}