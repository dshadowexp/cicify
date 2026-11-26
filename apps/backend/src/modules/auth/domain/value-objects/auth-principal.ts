export interface AuthPrincipal {
    userId: string;
    authUserId: string;
    sessionId: string;

    email: string;
    emailVerified: boolean;
}