import type { LocationBuffer } from "../application/location-buffer.ts";
import type { DriverLocationRepository } from "../domain/repository/location.repository.ts";

export interface LocationBufferWorkerOptions {
    flushIntervalMs: number;
    maxBatchSize: number;
}

export class LocationBufferWorker {
    private running = false;
    private flushing = false;
    private timer?: ReturnType<typeof setInterval> | undefined;
    private readonly buffer: LocationBuffer;
    private readonly repository: DriverLocationRepository;
    private readonly options: LocationBufferWorkerOptions;

    constructor(
        buffer: LocationBuffer,
        repository: DriverLocationRepository,
        options: LocationBufferWorkerOptions,
    ) {
        this.buffer = buffer;
        this.repository = repository;
        this.options = options;
    }

    start(): void {
        if (this.running) return;

        this.running = true;

        this.timer = setInterval(() => {
            void this.flush();
        }, this.options.flushIntervalMs);
    }

    async stop(): Promise<void> {
        this.running = false;

        if (this.timer) {
            clearInterval(this.timer);
            this.timer = undefined;
        }

        while (this.buffer.size > 0) {
            await this.flush();
        }
    }

    private async flush(): Promise<void> {
        if (this.flushing || (!this.running && this.buffer.size === 0))
            return;
        
        this.flushing = true;
        const batch = this.buffer.drain();
        if (batch.length === 0) 
            return;

        try {
            for (let i = 0; i < batch.length; i += this.options.maxBatchSize) {
                const chunk = batch.slice(i, i + this.options.maxBatchSize);

                try {
                    await this.repository.updateMany(chunk);
                } catch (error) {
                    for (const location of chunk) {
                        this.buffer.offer(location);
                    }

                    throw error;
                }
            }
        } finally {
            this.flushing = false
        }
    }
}
