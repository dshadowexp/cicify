import { randomUUID } from "node:crypto";
import type { DriverDiscovery } from "../ports/driver-discovery.ts";
import type { OfferDelivery } from "../ports/offer-delivery.ts";
import type { DispatchScheduler } from "../ports/dispatch-scheduler.ts";
import { DriverSelectionPolicy } from "../../domain/policies/driver-selection.policy.ts";
import type { DriverSelectionOptions } from "../../domain/policies/driver-selection.policy.ts";
import type { DispatchRepository } from "@modules/dispatch/domain/repository/dispatch-repository.ts";

export interface DispatchLocation {
    latitude: number;
    longitude: number;
}

export interface DispatchWorkItem {
    dispatchSessionId: string;
    deliveryId: string;
    tenantId: string;
    pickup: DispatchLocation;
}

export class DispatchOrchestrator {
    constructor(
        private readonly repository: DispatchRepository,
        private readonly discovery: DriverDiscovery,
        private readonly selectionPolicy: DriverSelectionPolicy,
        private readonly offerDelivery: OfferDelivery,
        private readonly scheduler: DispatchScheduler,
        private readonly options: DriverSelectionOptions,
    ) {}

    async execute(work: DispatchWorkItem): Promise<void> {
        const session = await this.repository.findSessionById(
            work.dispatchSessionId,
        );

        if (!session || session.status === "ASSIGNED" ||
            session.status === "CANCELLED" ||
            session.status === "EXHAUSTED" ||
            session.status === "ACCEPTING") {
            return;
        }

        // Fetch drivers previously offered this session.
        // The repository implementation should return these IDs.
        const excludedDriverIds = await this.repository.findPreviouslyOfferedDriverIds(session.id);

        const candidates = await this.discovery.findCandidates({
            latitude: work.pickup.latitude,
            longitude: work.pickup.longitude,
            radiusMeters: this.options.maxDistanceMeters,
            limit: 100,
            excludedDriverIds,
        });

        const selected = this.selectionPolicy.select(
            candidates,
            new Date(),
            this.options,
        );

        const candidate = selected[0];

        if (!candidate) {
            await this.repository.markExhaustedIfNoCandidates(
                session.id,
            );

            return;
        }

        const now = new Date();
        const expiresAt = new Date(now.getTime() + 20_000);

        const offer = await this.repository.createOffer({
            id: randomUUID(),
            dispatchSessionId: session.id,
            deliveryId: session.deliveryId,
            driverId: candidate.driverId,
            offeredAt: now,
            expiresAt,
        });

        await this.offerDelivery.sendOffer({
            offerId: offer.id,
            dispatchSessionId: session.id,
            deliveryId: session.deliveryId,
            driverId: candidate.driverId,
            expiresAt,
        });

        await this.scheduler.scheduleOfferExpiration({
            offerId:  offer.id,
            expiresAt: expiresAt,
            idempotencyKey: ''
        });
    }
}