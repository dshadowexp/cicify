import type { DriverLocationRepository } from "../domain/repository/location.repository.ts";

export interface StaleLocationWorkerOptions {
  intervalMs: number;
  staleAfterMs: number;
  batchSize: number;
}

export class StaleLocationWorker {
    private running = false;
    private timer?: ReturnType<typeof setInterval> | undefined;
    private readonly repository: DriverLocationRepository;
    private readonly options: StaleLocationWorkerOptions;

    constructor(
        repository: DriverLocationRepository,
        // private readonly events: LocationEventPublisher,
        options: StaleLocationWorkerOptions,
    ) {
        this.repository = repository;
        this.options = options;
    }

    start(): void {
        if (this.running) return;

        this.running = true;

        this.timer = setInterval(() => {
            void this.runOnce().catch((error) => {
                console.error("Stale location worker failed", error);
            });
        }, this.options.intervalMs);
    }

    async stop(): Promise<void> {
        this.running = false;

        if (this.timer) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
    }

    async runOnce(): Promise<void> {
        const cutoff = Date.now() - this.options.staleAfterMs;

        const driverIds = await this.repository.findStaleDrivers(cutoff,this.options.batchSize);

        for (const driverId of driverIds) {
            await this.repository.remove(driverId);

            // await this.events.publishLocationStale({driverId, timestamp: Date.now()});
        }
    }
}
