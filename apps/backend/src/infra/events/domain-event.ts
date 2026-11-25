export interface DomainEvent<TPayload = unknown> {
    id: string;
    type: string;
    aggregateType: string;
    aggregateId: string;
    occurredAt: Date;
    payload: TPayload;
}