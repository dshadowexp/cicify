import type { LocationRepository } from "../domain/repository/location.repository.ts";

export interface StaleLocationWorkerDeps {
    locationRepo: LocationRepository,
    options: {
        intervalMs: number;
        staleAfterMs: number;
        batchSize: number;
    }
}

export class StaleLocationWorker {
    private running = false;
    private timer?: ReturnType<typeof setInterval> | undefined;
    private runPromise: Promise<number> | undefined;
    private readonly deps: StaleLocationWorkerDeps;

    constructor(deps: StaleLocationWorkerDeps) {
        this.deps = deps;
    }

    start(): void {
        if (this.running) 
            return;

        this.running = true;

        this.timer = setInterval(() => {
            void this.runOnce().catch((error) => {
                console.error("Stale location worker failed", error);
            });
        }, this.deps.options.intervalMs);
    }

    async stop(): Promise<void> {
        this.running = false;

        if (this.timer) {
            clearInterval(this.timer);
            this.timer = undefined;
        }

        if (this.runPromise) {
            await this.runPromise;
        }
    }

    async runOnce(): Promise<number> {
        if (this.runPromise) {
            return this.runPromise;
        }

        this.runPromise = this.cleanup().finally(() => {
            this.runPromise = undefined;
        });

        return this.runPromise;
    }

    private async cleanup(): Promise<number> {
        const cutoff = Date.now() - this.deps.options.staleAfterMs;

        const driverIds = await this.deps.locationRepo.findStaleDrivers(cutoff, this.deps.options.batchSize);

        if (driverIds.length === 0) {
            return 0;
        }

        const removed = await this.deps.locationRepo.removeStale(driverIds, cutoff);

        return removed;
    }
}
