export const IdentityProvider = {
    PASSWORD: "PASSWORD",
    GOOGLE: "GOOGLE",
    APPLE: "APPLE",
} as const;

export type IdentityProvider = typeof IdentityProvider[keyof typeof IdentityProvider];

export const AuthSessionStatus = {
    ACTIVE: "ACTIVE",
    REVOKED: "REVOKED",
    EXPIRED: "EXPIRED",
} as const;

export type AuthSessionStatus = typeof AuthSessionStatus[keyof typeof AuthSessionStatus];