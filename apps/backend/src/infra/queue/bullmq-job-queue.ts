import { Queue, type JobsOptions } from "bullmq";
import type {
  EnqueueOptions,
  JobQueue,
} from "./job-queue.js";

export interface BullMqConnectionOptions {
    host: string;
    port: number;
    username?: string;
    password?: string;
    db?: number;
    tls?: object;
}

export class BullMqJobQueue implements JobQueue {
    private readonly queues = new Map<string, Queue>();

    constructor(
        private readonly connection: BullMqConnectionOptions,
    ) {}

    private getQueue(name: string): Queue {
        let queue = this.queues.get(name);

        if (!queue) {
            queue = new Queue(name, {
                connection: {
                ...this.connection,
                maxRetriesPerRequest: null,
                },
            });

            this.queues.set(name, queue);
        }

        return queue;
    }

    async add<T>(
        queueName: string,
        jobName: string,
        data: T,
        options: EnqueueOptions = {},
    ): Promise<void> {
        const jobOptions: JobsOptions = {
            ...(options.jobId ? { jobId: options.jobId } : {}),
            ...(options.delay !== undefined
                ? { delay: options.delay }
                : {}),
            attempts: options.attempts ?? 5,
            backoff: options.backoff ?? {
                type: "exponential",
                delay: 1_000,
            },
            removeOnComplete: {
                age: 7 * 24 * 60 * 60,
                count: 100_000,
            },
            removeOnFail: false,
        };

        await this.getQueue(queueName).add(
            jobName,
            data,
            jobOptions,
        );
    }

    async close(): Promise<void> {
        await Promise.all(
            [...this.queues.values()].map((queue) =>
                queue.close(),
            ),
        );

        this.queues.clear();
    }
}