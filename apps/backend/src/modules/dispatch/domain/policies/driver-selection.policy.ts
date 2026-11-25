import type { DriverCandidate } from "../value-objects/driver-candidate.js";

export interface DriverSelectionOptions {
    maxDistanceMeters: number;
    maxLocationAgeMs: number;
    maxCandidates: number;
    minimumRating: number;
}

export class DriverSelectionPolicy {
    select(
        candidates: DriverCandidate[],
        now: Date,
        options: DriverSelectionOptions,
    ): DriverCandidate[] {
        const eligible = candidates.filter((candidate) => {
            const locationAge = now.getTime() - candidate.lastLocationAt.getTime();

            return (
                candidate.distanceMeters <= options.maxDistanceMeters &&
                locationAge >= 0 &&
                locationAge <= options.maxLocationAgeMs &&
                candidate.rating >= options.minimumRating
            );
        });

        eligible.sort((a, b) => {
            const scoreDifference = this.score(b) - this.score(a);

            if (scoreDifference !== 0) {
                return scoreDifference;
            }

            return a.driverId.localeCompare(b.driverId);
        });

        return eligible.slice(0, options.maxCandidates);
    }

    private score(candidate: DriverCandidate): number {
        const distanceScore = 1 - Math.min(candidate.distanceMeters / 10_000, 1);

        const arrivalScore = 1 - Math.min(candidate.estimatedArrivalSeconds / 1_200, 1);

        const ratingScore = candidate.rating / 5;

        const experienceScore = Math.min(candidate.completedDeliveries / 500, 1);

        const acceptanceScore = candidate.acceptanceRate;

        return (
            distanceScore * 0.35 +
            arrivalScore * 0.30 +
            ratingScore * 0.15 +
            experienceScore * 0.05 +
            acceptanceScore * 0.15
        );
    }
}