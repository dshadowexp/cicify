// modules/location/infrastructure/redis-location-repository.ts
import type { RedisClientType } from "redis";
import type { LocationRepository } from "../domain/repository/location.repository.ts";
import type { DriverLocation } from "../domain/entities/driver-location.ts";
import { UPDATE_LOCATION_SCRIPT } from "./scripts/update-location-script.ts";
import { REMOVE_STALE_SCRIPT } from "./scripts/remove-stale-script.ts";

const CELL_PREFIX = "loc:cell:";
const hKey = (id: string) => `loc:driver:${id}`;
const cKey = (cell: string) => `${CELL_PREFIX}:${cell}`;
const UPDATED = "loc:updated";

export class RedisLocationRepository implements LocationRepository {
    private readonly redis: RedisClientType;

    constructor(redis: RedisClientType) {
        this.redis = redis;
    }

    async updateMany(locs: DriverLocation[]): Promise<Set<string>> {
        const accepted = new Set<string>();

        if (!locs.length) {
            return accepted;
        }

        const now = Date.now();

        const multi = this.redis.multi();

        for (const loc of locs) {
            multi.eval(UPDATE_LOCATION_SCRIPT, {
                keys: [
                    hKey(loc.driverId),
                    UPDATED,
                    cKey(loc.cell),
                ],
                arguments: [
                    loc.driverId,
                    String(loc.sequence),
                    String(loc.coordinates.latitude),
                    String(loc.coordinates.longitude),
                    String(loc.heading),
                    String(loc.speed),
                    String(loc.accuracy),
                    String(loc.timestamp),
                    loc.cell,
                    String(now),
                    CELL_PREFIX,
                ],
            });
        }

        const results = await multi.exec();

        results.forEach((result, index) => {
            if (Number(result) === 1) {
                accepted.add(locs[index]!.driverId);
            }
        });

        return accepted;
    }

    async get(driverId: string) {
        return (await this.getMany([driverId]))[0] ?? null;
    }

    async getMany(ids: string[]): Promise<(DriverLocation | null)[]> {
        if (!ids.length)
            return [];

        const multi = this.redis.multi();
        for (const id of ids) {
            multi.hGetAll(hKey(id));
        }

        const rows = (await multi.exec()) as unknown as Record<string, string>[];
        return rows.map((row, index) => {
            if (!row || !row.lat || !row.lng || !row.seq) {
                return null;
            }

            return this.parse(ids[index]!, row);
        });
    }

    async getDriversInCells(cells: string[]) {
        if (!cells.length) {
            return [];
        }

        const multi = this.redis.multi();

        for (const cell of cells) {
            multi.sMembers(cKey(cell));
        }

        const sets = (await multi.exec()) as unknown as string[][];

        return [...new Set(sets.flat())];
    }

    async remove(driverId: string) {
        const cell = await this.redis.hGet(hKey(driverId), "cell");
        const m = this.redis.multi();
        if (cell) m.sRem(cKey(cell), driverId);
        m.del(hKey(driverId));
        m.zRem(UPDATED, driverId);
        await m.exec();
    }

    findStaleDrivers(olderThan: number, limit: number) {
        return this.redis.zRangeByScore(UPDATED, 0, olderThan, {
            LIMIT: { offset: 0, count: limit },
        });
    }

    async removeStale(
        driverIds: string[],
        cutoff: number,
    ): Promise<number> {
        if (!driverIds.length) return 0;

        let removed = 0;

        const results = await Promise.all(
            driverIds.map((driverId) =>
                this.redis.eval(REMOVE_STALE_SCRIPT, {
                    keys: [
                        hKey(driverId),
                        UPDATED,
                    ],
                    arguments: [
                        driverId,
                        String(cutoff),
                        "drivers:locations:cell:",
                    ],
                })
            )
        );

        for (const result of results) {
            removed += Number(result);
        }

        return removed;
    }

    private parse(id: string, r: Record<string, string>): DriverLocation {
        return {
            driverId: id,
            coordinates: { latitude: +r.lat!, longitude: +r.lng! },
            heading: +r.heading!,
            speed: +r.speed!,
            accuracy: +r.acc!,
            sequence: +r.seq!,
            timestamp: +r.ts!,
            cell: r.cell!,
        };
    }
}