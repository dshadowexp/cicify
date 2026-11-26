import type { Pool } from "pg";

import type { Driver, DriverAvailability, DriverStatus } from "../../domain/entities/driver.ts";
import type { DriverRepository } from "@modules/drivers/domain/repository/driver.repository.ts";
import type { DriverAvailabilityLookup } from "@modules/drivers/application/ports/driver-availability-lookup.ts";


interface DriverRow {
    id: string;
    user_id: string;
    status: DriverStatus;
    availability: DriverAvailability;
    created_at: Date;
    updated_at: Date;
}

function toDriver(row: DriverRow): Driver {
    return {
        id: row.id,
        userId: row.user_id,
        status: row.status,
        availability: row.availability,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export class PostgresDriverRepository
    implements DriverRepository, DriverAvailabilityLookup
{
    constructor(private readonly db: Pool) {}

    async findById(driverId: string): Promise<Driver | null> {
        const result = await this.db.query<DriverRow>(
            `
            SELECT
                id,
                user_id,
                status,
                availability,
                created_at,
                updated_at
            FROM drivers
            WHERE id = $1
            LIMIT 1
            `,
            [driverId]
        );

        const row = result.rows[0];

        return row ? toDriver(row) : null;
    }

    async findByUserId(userId: string): Promise<Driver | null> {
        const result = await this.db.query<DriverRow>(
            `
            SELECT
                id,
                user_id,
                status,
                availability,
                created_at,
                updated_at
            FROM drivers
            WHERE user_id = $1
            LIMIT 1
            `,
            [userId]
        );

        const row = result.rows[0];

        return row ? toDriver(row) : null;
    }

    async setAvailability(
        driverId: string,
        availability: DriverAvailability
    ): Promise<Driver | null> {
        const result = await this.db.query<DriverRow>(
            `
            UPDATE drivers
            SET
                availability = $2,
                updated_at = NOW()
            WHERE
                id = $1
                AND status = 'ACTIVE'
            RETURNING
                id,
                user_id,
                status,
                availability,
                created_at,
                updated_at
            `,
            [driverId, availability]
        );

        const row = result.rows[0];

        return row ? toDriver(row) : null;
    }

    async findAvailableDriverIds(
        driverIds: string[]
    ): Promise<Set<string>> {
        if (driverIds.length === 0) {
            return new Set();
        }

        const result = await this.db.query<{ id: string }>(
            `
            SELECT id
            FROM drivers
            WHERE
                id = ANY($1::uuid[])
                AND status = 'ACTIVE'
                AND availability = 'AVAILABLE'
            `,
            [driverIds]
        );

        return new Set(result.rows.map((row) => row.id));
    }
}