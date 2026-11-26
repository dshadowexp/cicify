import type { DriverLicense } from "../entities/driver-license.ts";

export interface CreateDriverLicenseInput {
    driverId: string;
    licenseClass: string;
    issuingJurisdiction: string;
    licenseNumberEncrypted: Buffer;
    licenseNumberLast4: string;
    issuedAt: Date | null;
    expiresAt: Date;
    documentKey: string | null;
}

export interface DriverLicenseRepository {
    create(
        input: CreateDriverLicenseInput
    ): Promise<DriverLicense>;

    findCurrentByDriverId(
        driverId: string
    ): Promise<DriverLicense | null>;

    findById(
        licenseId: string
    ): Promise<DriverLicense | null>;

    updateVerification(
        licenseId: string,
        status: DriverLicense["verificationStatus"],
        verifiedBy: string
    ): Promise<DriverLicense | null>;
}