import { BullMqJobQueue, WorkerRegistry, type BullMqConnectionOptions } from "./index.ts";


export function createQueueRuntime(
  connection: BullMqConnectionOptions,
) {
    const queue = new BullMqJobQueue(connection);
    const workers = new WorkerRegistry(connection);

    return {
        queue,
        workers,

        async close() {
            await workers.close();
            await queue.close();
        },
    };
}