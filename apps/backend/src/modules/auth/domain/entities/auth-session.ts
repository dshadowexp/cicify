import type { AuthSessionStatus } from "../enums.ts";

export interface AuthSessionProps {
    id: string;
    userId: string;
    status: AuthSessionStatus;

    userAgent: string | null;
    ipAddress: string | null;
    deviceName: string | null;

    createdAt: Date;
    lastUsedAt: Date;
    expiresAt: Date;
    revokedAt: Date | null;
}

export class AuthSession {
    private constructor(
        private readonly props: AuthSessionProps,
    ) {}

    static create(props: AuthSessionProps): AuthSession {
        if (props.expiresAt <= props.createdAt) {
            throw new Error("Session expiry must follow creation");
        }

        if (
            props.status === "REVOKED" &&
            props.revokedAt === null
        ) {
            throw new Error("Revoked sessions require revokedAt");
        }

        return new AuthSession(props);
    }

    get id() { return this.props.id; }
    get userId() { return this.props.userId; }
    get status() { return this.props.status; }
    get expiresAt() { return this.props.expiresAt; }
    get lastUsedAt() { return this.props.lastUsedAt; }

    isActive(now = new Date()): boolean {
        return (
            this.props.status === "ACTIVE" &&
            this.props.expiresAt > now
        );
    }

    revoke(now = new Date()): void {
        if (this.props.status !== "ACTIVE") return;

        this.props.status = "REVOKED";
        this.props.revokedAt = now;
    }

    expire(now = new Date()): void {
        if (
            this.props.status !== "ACTIVE" ||
            this.props.expiresAt > now
        ) {
            return;
        }

        this.props.status = "EXPIRED";
    }
}