import {
  Worker,
  type Job,
} from "bullmq";

import type { BullMqConnectionOptions } from "./bullmq-job-queue.js";

export type JobHandler<T = unknown> = (
  job: Job<T>,
) => Promise<void>;

export class WorkerRegistry {
    private readonly handlers = new Map<
        string,
        Map<string, JobHandler>
    >();

    private readonly workers: Worker[] = [];

    constructor(
        private readonly connection: BullMqConnectionOptions,
    ) {}

    register<T>(
        queueName: string,
        jobName: string,
        handler: JobHandler<T>,
    ): void {
        const queueHandlers =
        this.handlers.get(queueName) ?? new Map();

        if (queueHandlers.has(jobName)) {
            throw new Error(
                `Duplicate job handler: ${queueName}/${jobName}`,
            );
        }

        queueHandlers.set(jobName, handler as JobHandler);

        this.handlers.set(queueName, queueHandlers);
    }

    start(concurrency = 10): void {
        for (const [queueName, handlers] of this.handlers) {
            const worker = new Worker(
                queueName,
                async (job) => {
                    const handler = handlers.get(job.name);

                    if (!handler) {
                        throw new Error(
                        `No handler for ${queueName}/${job.name}`,
                        );
                    }

                    await handler(job);
                },
                {
                    connection: {
                        ...this.connection,
                        maxRetriesPerRequest: null,
                    },
                    concurrency,
                },
            );

            worker.on("failed", (job, error) => {
                console.error("Queue job failed", {
                    queueName,
                    jobId: job?.id,
                    jobName: job?.name,
                    error,
                });
            });

            worker.on("error", (error) => {
                console.error(
                `Worker error for queue ${queueName}`,
                error,
                );
            });

            this.workers.push(worker);
        }
    }

    async close(): Promise<void> {
        await Promise.all(
            this.workers.map((worker) => worker.close()),
        );

        this.workers.length = 0;
    }
}