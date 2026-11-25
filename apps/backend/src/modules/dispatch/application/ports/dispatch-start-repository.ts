export interface CreateDispatchSessionInput {
    id: string;
    deliveryId: string;
    tenantId: string;
    maxAttempts: number;
    now: Date;
}

export interface DispatchStartRepository {
    createOrGetSession(
        input: CreateDispatchSessionInput,
    ): Promise<{
        id: string;
        deliveryId: string;
        status: string;
    }>;
}