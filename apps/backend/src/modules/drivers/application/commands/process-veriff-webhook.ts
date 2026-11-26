
import type { DriverVerificationResultRepository } from "@modules/drivers/domain/repository/verification-result-repository.ts";
import type { VeriffDecision } from "../ports/veriff-decision.ts";

interface ProcessVeriffWebhookDeps {
    verificationRepo: DriverVerificationResultRepository;
}

export class ProcessVeriffWebhook {
    constructor(
        private readonly deps: ProcessVeriffWebhookDeps
    ) {}

    async execute(decision: VeriffDecision): Promise<void> {
        await this.deps.verificationRepo.applyDecision(decision);
    }
}