import type { VeriffDecision } from "@modules/drivers/application/ports/veriff-decision.ts";

export interface DriverVerificationResultRepository {
    applyDecision(
        decision: VeriffDecision
    ): Promise<void>;
}