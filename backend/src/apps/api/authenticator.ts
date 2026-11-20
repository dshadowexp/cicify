export interface ApiAuthenticator {
    authenticate(token: string): Promise<{
        userId: string;
    } | null>;
}

export class JwtDriverAuthenticator implements ApiAuthenticator {
    authenticate(token: string): Promise<{
        userId: string;
    } | null> {
        throw new Error("Method not implemented.");
    }
}