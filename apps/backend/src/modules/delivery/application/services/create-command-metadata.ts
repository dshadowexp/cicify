import { createHash } from "node:crypto";

export interface CommandMetadataInput {
    tenantId: string;
    idempotencyKey: string;
    commandType: string;
    payload: Record<string, unknown>;
}

export function createCommandMetadata(
    input: CommandMetadataInput,
) {
    const requestHash = createHash("sha256")
        .update(JSON.stringify({
            commandType: input.commandType,
            tenantId: input.tenantId,
            payload: input.payload,
        }))
        .digest("hex");

    return {
        commandType: input.commandType,
        idempotencyKey: `${input.tenantId}:${input.idempotencyKey}`,
        requestHash,
    };
}
