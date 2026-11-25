import type { DriverCandidate } from "../../domain/value-objects/driver-candidate.js";

export interface DriverSearchCriteria {
    latitude: number;
    longitude: number;
    radiusMeters: number;
    limit: number;
    excludedDriverIds: string[];
}

export interface DriverDiscovery {
    findCandidates(
        criteria: DriverSearchCriteria,
    ): Promise<DriverCandidate[]>;
}