import type { Pool } from "pg";
import type { VeriffDecision } from "../../application/ports/veriff-decision.ts";
import type { DriverVerificationResultRepository } from "@modules/drivers/domain/repository/verification-result-repository.ts";


export class PostgresDriverVerificationRepository implements DriverVerificationResultRepository {
    constructor(private readonly db: Pool) {}

    async applyDecision(decision: VeriffDecision): Promise<void> {
        const client = await this.db.connect();

        try {
            await client.query("BEGIN");

            const result = await client.query<{
                id: string;
                driver_id: string;
                decision_at: Date | null;
            }>(
                `
                SELECT id, driver_id, decision_at
                FROM driver_verifications
                WHERE provider = 'VERIFF'
                  AND provider_session_id = $1
                FOR UPDATE
                `,
                [decision.sessionId]
            );

            const verification = result.rows[0];

            if (!verification) {
                throw new Error(
                    `Unknown Veriff session: ${decision.sessionId}`
                );
            }

            const decisionAt = decision.decisionAt ?? new Date();

            // Ignore duplicate or older decisions.
            if (
                verification.decision_at &&
                verification.decision_at.getTime() > decisionAt.getTime()
            ) {
                await client.query("COMMIT");
                return;
            }

            await client.query(
                `
                UPDATE driver_verifications
                SET
                    status = $2,
                    decision_code = $3,
                    decision_reason = $4,
                    decision_at = $5,
                    updated_at = NOW()
                WHERE id = $1
                `,
                [
                    verification.id,
                    decision.status,
                    decision.code,
                    decision.reason,
                    decisionAt,
                ]
            );

            if (decision.status === "APPROVED") {
                const country = decision.document.country;
                const expiry = decision.document.validUntil;

                // Only persist a usable licence record when the
                // necessary extracted information is available.
                if (
                    (country === "CA" || country === "GH") &&
                    expiry &&
                    /^\d{4}-\d{2}-\d{2}$/.test(expiry)
                ) {
                    const expiryDate = new Date(`${expiry}T00:00:00.000Z`);

                    const validDate =
                        !Number.isNaN(expiryDate.getTime()) &&
                        expiryDate.toISOString().slice(0, 10) === expiry;

                    if (validDate) {
                        const expired = expiryDate.getTime() <
                            Date.UTC(
                                new Date().getUTCFullYear(),
                                new Date().getUTCMonth(),
                                new Date().getUTCDate()
                            );

                        await client.query(
                            `
                            INSERT INTO driver_licenses (
                                driver_id,
                                issuing_jurisdiction,
                                license_classes,
                                expires_at,
                                verification_status,
                                verified_at
                            )
                            VALUES ($1, $2, $3, $4, $5, $6)
                            ON CONFLICT (driver_id)
                            DO UPDATE SET
                                issuing_jurisdiction = EXCLUDED.issuing_jurisdiction,
                                license_classes = EXCLUDED.license_classes,
                                expires_at = EXCLUDED.expires_at,
                                verification_status = EXCLUDED.verification_status,
                                verified_at = EXCLUDED.verified_at,
                                updated_at = NOW()
                            `,
                            [
                                verification.driver_id,
                                country,
                                decision.licenseClasses,
                                expiry,
                                expired ? "EXPIRED" : "APPROVED",
                                decisionAt,
                            ]
                        );
                    }
                }
            }

            await client.query("COMMIT");
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    }
}