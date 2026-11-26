export interface CredentialEncryption {
    encrypt(plaintext: string): Promise<Buffer>;
}