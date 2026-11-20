import type { DriverLocation } from "@common/index.ts";


export class LocationBuffer {
    private pending = new Map<string, DriverLocation>();
    private readonly maxDrivers: number;

    constructor(maxDrivers: number) {
        this.maxDrivers = maxDrivers;
    }

    offer(location: DriverLocation): void {
        const existing = this.pending.get(location.driverId);

        if (existing && location.sequence <= existing.sequence) {
            return;
        }

        if (!existing && this.pending.size >= this.maxDrivers) {
            throw new Error("Location buffer is full");
        }

        this.pending.set(location.driverId, location);
    }

    drain(): DriverLocation[] {
        const batch = this.pending;
        this.pending = new Map();

        return Array.from(batch.values());
    }

    get size(): number {
        return this.pending.size;
    }
}
