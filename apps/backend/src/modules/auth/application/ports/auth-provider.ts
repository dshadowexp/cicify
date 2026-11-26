export interface InternalAuthUser {
    id: string;
    email: string;
    emailVerifiedAt: Date | null;
    status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
}

export interface AuthIdentityLookup {
    findInternalUserByExternalIdentity(input: {
        provider: string;
        providerSubject: string;
    }): Promise<InternalAuthUser | null>;
}