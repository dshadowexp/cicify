export interface RealtimeMessage {
    type: string;
    payload: unknown;
    timestamp: number;
}

export interface RealtimePublisher {
    toTopic(
        topic: string,
        message: RealtimeMessage,
    ): Promise<void>;
}