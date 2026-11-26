import type { DriverLicenseRepository } from "@modules/drivers/domain/repository/driver-license.repository.ts";
import type { CredentialEncryption } from "../ports/credential-encryption.ts";

interface SubmitDriverLicenseInput {
    driverId: string;
    licenseClass: string;
    issuingJurisdiction: string;
    licenseNumber: string;
    issuedAt: Date | null;
    expiresAt: Date;
    documentKey: string | null;
}

interface SubmitDriverLicenseDeps {
    licenseRepo: DriverLicenseRepository;
    encryption: CredentialEncryption;
}

export class SubmitDriverLicense {
    constructor(private readonly deps: SubmitDriverLicenseDeps) {}

    async execute(input: SubmitDriverLicenseInput) {
        if (!input.licenseNumber.trim()) {
            throw new Error("License number is required");
        }

        if (input.expiresAt.getTime() <= Date.now()) {
            throw new Error("License has expired");
        }

        const encryptedNumber = await this.deps.encryption.encrypt(
            input.licenseNumber
        );

        return this.deps.licenseRepo.create({
            driverId: input.driverId,
            licenseClass: input.licenseClass,
            issuingJurisdiction: input.issuingJurisdiction,
            licenseNumberEncrypted: encryptedNumber,
            licenseNumberLast4: input.licenseNumber.slice(-4),
            issuedAt: input.issuedAt,
            expiresAt: input.expiresAt,
            documentKey: input.documentKey,
        });
    }
}