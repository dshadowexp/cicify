
export type LicenseVerificationStatus = 
    | 'PENDING'
    | 'APPROVED'
    | 'REJECTED'
    | 'EXPIRED';

export interface DriverLicense {
    id: string;
    driverId: string;

    licenseClass: string;
    issuingJurisdiction: string;

    licenseNumberLast4: string | null;

    issuedAt: Date | null;
    expiresAt: Date;

    documentKey: string | null;

    verificationStatus: LicenseVerificationStatus;

    verifiedAt: Date | null;
    verifiedBy: string | null;

    isCurrent: boolean;

    createdAt: Date;
    updatedAt: Date;
}