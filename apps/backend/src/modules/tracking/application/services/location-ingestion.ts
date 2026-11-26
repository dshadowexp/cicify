import { H3 } from "../../domain/services/geo-indexer.ts";
import type { Location } from "@cicify/shared-types";
import type { DriverSession } from "@common/domain/driver-session.ts";
import type { RealtimePublisher } from "@common/realtime/realtime-publisher.ts";
import type { LocationRepository } from "../../domain/repository/location.repository.ts";
import type { ActiveDeliveryLookup } from "../ports/active-delivery-lookup.ts";


export interface LocationIngestionDeps {
    locationRepo: LocationRepository
    activeLookup: ActiveDeliveryLookup
    publisher: RealtimePublisher;
    options: {
        flushIntervalMs: number;
        maxBatchSize: number;
    }
}

type BufferedLocation = {
    session: DriverSession;
    payload: Location;
    receivedAt: number;
};

export class LocationIngestion {
    private running = false;
    private flushPromise?: Promise<void> | undefined;
    private timer?: ReturnType<typeof setInterval> | undefined;

    private latest: Map<string, BufferedLocation> = new Map();

    private readonly deps: LocationIngestionDeps;
    
    constructor(deps: LocationIngestionDeps) {
        this.deps = deps;
    }

    ingest(session: DriverSession, payload: Location, receivedAt: number) {
        const now = Date.now();
        if (
            payload.sequence <= session.lastSequence
            || payload.timestamp < now - 30_000
            || payload.timestamp > now + 5_000
        )
            return;
        
        session.lastSequence = payload.sequence;
        this.latest.set(session.driverId, { session, payload, receivedAt });
    }

    start() {
        if (this.running) 
            return;

        this.running = true;

        this.timer = setInterval(() => {
            void this.flush().catch((error) => {
                console.error("Location buffer flush failed", error);
            })
        }, this.deps.options.flushIntervalMs);
    }

    async stop(): Promise<void> {
        this.running = false;

        if (this.timer) {
            clearInterval(this.timer);
            this.timer = undefined;
        }

        while (this.latest.size > 0 || this.flushPromise) {
            await this.flush();
        }
    }

    private flush(): Promise<void> {
        // Every caller shares the same in-flight flush.
        if (this.flushPromise) {
            return this.flushPromise;
        }

        this.flushPromise = this.flushBatch().finally(() => {
            this.flushPromise = undefined;
        });

        return this.flushPromise;
    }

    private async flushBatch() {
        if (!this.latest.size) 
            return;

        const batch = [...this.latest.entries()].slice(
            0,
            this.deps.options.maxBatchSize,
        );

        for (const [driverId] of batch) {
            this.latest.delete(driverId);
        }

        const locations = batch.map(
            ([, { session, payload, receivedAt }]) => ({
                driverId: session.driverId,
                coordinates: {
                    latitude: payload.latitude,
                    longitude: payload.longitude,
                },
                heading: payload.heading,
                speed: payload.speed,
                accuracy: payload.accuracy,
                sequence: payload.sequence,
                timestamp: receivedAt,
                cell: H3.cell(
                    payload.latitude,
                    payload.longitude,
                ),
            }),
        );

        let persistedDriverIds: Set<string>;

        try {
            persistedDriverIds = await this.deps.locationRepo.updateMany(locations);
        } catch (error) {
            this.restoreBatch(batch);

            throw error;
        }

        const acceptedBatch = batch.filter(
            ([driverId]) => persistedDriverIds.has(driverId),
        );

        if (!acceptedBatch.length) return;

        const assignments = await this.deps.activeLookup.findByDriverIds(
            acceptedBatch.map(([driverId]) => driverId),
        );

        const publications = acceptedBatch.flatMap(
            ([, { session, payload, receivedAt }]) => {
                const assignment = assignments.get(session.driverId);

                if (!assignment) {
                    return [];
                }

                return [
                    this.deps.publisher.toTopic(
                        `delivery:${assignment.deliveryId}`,
                        {
                            type: "delivery.location",

                            payload: {
                                deliveryId: assignment.deliveryId,
                                assignmentVersion: assignment.assignmentVersion,

                                driverId: session.driverId,

                                latitude: payload.latitude,
                                longitude: payload.longitude,

                                heading: payload.heading,
                                speed: payload.speed,
                                accuracy: payload.accuracy,

                                sequence: payload.sequence,
                            },

                            timestamp: receivedAt,
                        },
                    ),
                ];
            },
        );

        const results = await Promise.allSettled(publications);

        for (const result of results) {
            if (result.status === "rejected") {
                console.error(
                    "Failed to publish driver location:",
                    result.reason,
                );
            }
        }
    }

    private restoreBatch(
        entries: Array<[string, BufferedLocation]>,
    ): void {
        for (const [driverId, failedLocation] of entries) {
            const current = this.latest.get(driverId);

            if (
                !current ||
                current.payload.sequence < failedLocation.payload.sequence
            ) {
                this.latest.set(driverId, failedLocation);
            }
        }
    }
}
