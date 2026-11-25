export interface EnqueueOptions {
    jobId?: string;
    delay?: number;
    attempts?: number;
    backoff?: {
        type: "fixed" | "exponential";
        delay: number;
    };
}

export interface JobQueue {
    add<T>(
        queueName: string,
        jobName: string,
        data: T,
        options?: EnqueueOptions,
    ): Promise<void>;
}