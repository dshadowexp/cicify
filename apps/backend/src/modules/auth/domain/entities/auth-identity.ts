import type { IdentityProvider } from "../enums.ts";

export interface AuthIdentityProps {
    id: string;
    userId: string;
    provider: IdentityProvider;
    providerSubject: string;
    createdAt: Date;
    updatedAt: Date;
}

export class AuthIdentity {
    private constructor(
        private readonly props: AuthIdentityProps,
    ) {}

    static create(props: AuthIdentityProps): AuthIdentity {
        if (!props.userId || !props.providerSubject) {
            throw new Error("Invalid authentication identity");
        }

        return new AuthIdentity(props);
    }

    get id() { return this.props.id; }
    get userId() { return this.props.userId; }
    get provider() { return this.props.provider; }
    get providerSubject() { return this.props.providerSubject; }
    get createdAt() { return this.props.createdAt; }
    get updatedAt() { return this.props.updatedAt; }
}