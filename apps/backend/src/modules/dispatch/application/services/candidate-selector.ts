import type { DriverDiscovery } from "../ports/driver-discovery.js";

import type { DriverCandidate } from "../../domain/value-objects/driver-candidate.js";

import { DriverSelectionPolicy, type DriverSelectionOptions } from "../../domain/policies/driver-selection.policy.js";

export interface SelectCandidatesInput {
    latitude: number;
    longitude: number;
    excludedDriverIds: string[];
}

export class CandidateSelector {
    constructor(
        private readonly discovery: DriverDiscovery,
        private readonly policy: DriverSelectionPolicy,
        private readonly options: DriverSelectionOptions,
    ) {}

    async select(
        input: SelectCandidatesInput,
    ): Promise<DriverCandidate[]> {
        const candidates = await this.discovery.findCandidates({
            latitude: input.latitude,
            longitude: input.longitude,
            radiusMeters: this.options.maxDistanceMeters,
            limit: 100,
            excludedDriverIds: input.excludedDriverIds,
        });

        return this.policy.select(
            candidates,
            new Date(),
            this.options,
        );
    }
}