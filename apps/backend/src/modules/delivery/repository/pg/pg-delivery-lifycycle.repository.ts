
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type { DeliveryStatus } from "../domain/value-objects/delivery-status.ts";
import type { CancelDeliveryCommand, CompleteDeliveryCommand, DeliveryLifecycleRepository, DeliveryLifecycleResult, PickupDeliveryCommand, ReassignDriverCommand, UnassignDriverCommand } from "../domain/repository/delivery-lifecycle.repository.ts";
import type { Postgres } from "@infra/database/postgres/client.ts";
import type { DeliveryDomainEvent } from "../domain/events.ts";
import { Delivery } from "../domain/entities/delivery.ts";
import { DeliveryAssignment } from "../domain/value-objects/delivery-assignment.ts";
import { AssignmentVersion } from "../domain/value-objects/assignment-version.ts";



interface DeliveryRow {
    id: string;
    order_id: string;
    driver_id: string | null;
    status: DeliveryStatus;
    assignment_version: number;
    assignment_at: Date | null;
    revision: number;
    created_at: Date;
    updated_at: Date;
}

interface DriverRow {
    id: string;
    status: string;
    active_delivery_id: string | null;
}

interface ReceiptRow {
    command_type: string;
    request_hash: string;
    result: {
        deliveryId: string;
    };
}

interface LifecycleExecution {
    commandType: string;
    deliveryId: string;
    expectedRevision: number;
    idempotencyKey: string;
    requestHash: string;
}

export class DeliveryNotFoundError extends Error {
    constructor(deliveryId: string) {
        super(`Delivery ${deliveryId} was not found`);
        this.name = "DeliveryNotFoundError";
    }
}

export class DriverReservationConflictError extends Error {
    constructor(driverId: string, deliveryId: string) {
        super(
            `Driver ${driverId} does not hold the expected reservation for delivery ${deliveryId}`,
        );
        this.name = "DriverReservationConflictError";
    }
}

export class DriverNotAvailableError extends Error {
    constructor(driverId: string) {
        super(`Driver ${driverId} is not available`);
        this.name = "DriverNotAvailableError";
    }
}

export class DeliveryConcurrencyError extends Error {
    constructor(deliveryId: string) {
        super(`Delivery ${deliveryId} was modified concurrently`);
        this.name = "DeliveryConcurrencyError";
    }
}

export class IdempotencyConflictError extends Error {
    constructor(key: string) {
        super(`Idempotency key ${key} was reused with a different request`);
        this.name = "IdempotencyConflictError";
    }
}

export class PgDeliveryLifecycleRepository
    implements DeliveryLifecycleRepository
{
    constructor(private readonly database: Postgres) {}

    async unassignDriver(command: UnassignDriverCommand): Promise<DeliveryLifecycleResult> {
        return this.execute(command, "UNASSIGN_DRIVER", async (
            client,
            delivery,
        ) => {
            const previousDriverId = delivery.driverId;

            if (!previousDriverId) {
                throw new Error("Delivery has no assigned driver");
            }

            const event = delivery.unassignDriver();

            await this.persistDelivery(client, delivery, command.expectedRevision);

            await this.releaseDriver(
                client,
                previousDriverId,
                delivery.id,
            );

            await this.insertOutboxEvents(client, [event]);

            return [event];
        });
    }

    async reassignDriver(command: ReassignDriverCommand): Promise<DeliveryLifecycleResult> {
        return this.execute(command, "REASSIGN_DRIVER", async (
            client,
            delivery,
        ) => {
            const previousDriverId = delivery.driverId;

            if (!previousDriverId) {
                throw new Error("Delivery has no assigned driver");
            }

            if (previousDriverId === command.newDriverId) {
                throw new Error("New driver must differ from current driver");
            }

            // Lock both drivers in a deterministic order.
            const driverIds = [
                previousDriverId,
                command.newDriverId,
            ].sort();

            const drivers = await this.lockDrivers(client, driverIds);

            const oldDriver = drivers.find(
                (driver) => driver.id === previousDriverId,
            );

            const newDriver = drivers.find(
                (driver) => driver.id === command.newDriverId,
            );

            this.assertReservation(oldDriver, delivery.id);

            if (
                !newDriver ||
                newDriver.status !== "AVAILABLE" ||
                newDriver.active_delivery_id !== null
            ) {
                throw new DriverNotAvailableError(command.newDriverId);
            }

            const event = delivery.reassignDriver(command.newDriverId);

            await this.persistDelivery(client, delivery, command.expectedRevision);

            await this.releaseDriver(
                client,
                previousDriverId,
                delivery.id,
            );

            await this.reserveDriver(
                client,
                command.newDriverId,
                delivery.id,
            );

            await this.insertOutboxEvents(client, [event]);

            return [event];
        });
    }

    async pickup(command: PickupDeliveryCommand): Promise<DeliveryLifecycleResult> {
        return this.execute(command, "PICKUP_DELIVERY", async (
            client,
            delivery,
        ) => {
            const event = delivery.pickup();

            await this.persistDelivery(client, delivery, command.expectedRevision);
            await this.insertOutboxEvents(client, [event]);

            return [event];
        });
    }

    async complete(command: CompleteDeliveryCommand): Promise<DeliveryLifecycleResult> {
        return this.execute(command, "COMPLETE_DELIVERY", async (
            client,
            delivery,
        ) => {
            const driverId = delivery.driverId;

            if (!driverId) {
                throw new Error("Delivery has no assigned driver");
            }

            const [driver] = await this.lockDrivers(client, [driverId]);

            this.assertReservation(driver, delivery.id);

            const event = delivery.complete();

            await this.persistDelivery(client, delivery, command.expectedRevision);

            await this.releaseDriver(client, driverId, delivery.id);

            await this.insertOutboxEvents(client, [event]);

            return [event];
        });
    }

    async cancel(command: CancelDeliveryCommand): Promise<DeliveryLifecycleResult> {
        return this.execute(command, "CANCEL_DELIVERY", async (
            client,
            delivery,
        ) => {
            const driverId = delivery.driverId;

            if (driverId) {
                const [driver] = await this.lockDrivers(client, [driverId]);

                this.assertReservation(driver, delivery.id);
            }

            const event = delivery.cancel();

            await this.persistDelivery(client, delivery, command.expectedRevision);

            if (driverId) {
                await this.releaseDriver(client, driverId, delivery.id);
            }

            await this.insertOutboxEvents(client, [event]);

            return [event];
        });
    }

    private async execute(
        command: LifecycleExecution,
        commandType: string,
        operation: (
            client: PoolClient,
            delivery: Delivery,
        ) => Promise<DeliveryDomainEvent[]>,
    ): Promise<DeliveryLifecycleResult> {
        return this.database.transaction(async (client) => {
            // Serialize commands that reuse the same idempotency key.
            await client.query(
                `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
                [command.idempotencyKey],
            );

            const receipt = await this.findReceipt(
                client,
                command.idempotencyKey,
            );

            if (receipt) {
                if (
                    receipt.command_type !== commandType ||
                    receipt.request_hash !== command.requestHash
                ) {
                    throw new IdempotencyConflictError(
                        command.idempotencyKey,
                    );
                }

                const replayedDelivery = await this.findDelivery(
                    client,
                    receipt.result.deliveryId,
                );

                if (!replayedDelivery) {
                    throw new Error(
                        "Command receipt references a missing delivery",
                    );
                }

                return {
                    delivery: replayedDelivery,
                    events: [],
                    replayed: true,
                };
            }

            const delivery = await this.lockDelivery(
                client,
                command.deliveryId,
            );

            if (!delivery) {
                throw new DeliveryNotFoundError(command.deliveryId);
            }

            if (delivery.revision !== command.expectedRevision) {
                throw new DeliveryConcurrencyError(command.deliveryId);
            }

            const events = await operation(client, delivery);

            await client.query(
                `
                INSERT INTO command_receipts (
                    idempotency_key,
                    command_type,
                    request_hash,
                    result
                )
                VALUES ($1, $2, $3, $4::jsonb)
                `,
                [
                    command.idempotencyKey,
                    commandType,
                    command.requestHash,
                    JSON.stringify({
                        deliveryId: delivery.id,
                    }),
                ],
            );

            return {
                delivery,
                events,
                replayed: false,
            };
        });
    }

    private async lockDelivery(
        client: PoolClient,
        id: string,
    ): Promise<Delivery | null> {
        const result = await client.query<DeliveryRow>(
            `
            SELECT *
            FROM deliveries
            WHERE id = $1
            FOR UPDATE
            `,
            [id],
        );

        const row = result.rows[0];

        return row ? this.toDomain(row) : null;
    }

    private async findDelivery(
        client: PoolClient,
        id: string,
    ): Promise<Delivery | null> {
        const result = await client.query<DeliveryRow>(
            `SELECT * FROM deliveries WHERE id = $1`,
            [id],
        );

        const row = result.rows[0];

        return row ? this.toDomain(row) : null;
    }

    private async findReceipt(
        client: PoolClient,
        key: string,
    ): Promise<ReceiptRow | null> {
        const result = await client.query<ReceiptRow>(
            `
            SELECT command_type, request_hash, result
            FROM command_receipts
            WHERE idempotency_key = $1
            `,
            [key],
        );

        return result.rows[0] ?? null;
    }

    private async lockDrivers(
        client: PoolClient,
        ids: string[],
    ): Promise<DriverRow[]> {
        if (ids.length === 0) return [];

        const result = await client.query<DriverRow>(
            `
            SELECT id, status, active_delivery_id
            FROM drivers
            WHERE id = ANY($1::uuid[])
            ORDER BY id
            FOR UPDATE
            `,
            [ids],
        );

        return result.rows;
    }

    private assertReservation(
        driver: DriverRow | undefined,
        deliveryId: string,
    ): void {
        if (
            !driver ||
            driver.status !== "ON_DELIVERY" ||
            driver.active_delivery_id !== deliveryId
        ) {
            throw new DriverReservationConflictError(
                driver?.id ?? "unknown",
                deliveryId,
            );
        }
    }

    private async reserveDriver(
        client: PoolClient,
        driverId: string,
        deliveryId: string,
    ): Promise<void> {
        const result = await client.query(
            `
            UPDATE drivers
            SET
                status = 'ON_DELIVERY',
                active_delivery_id = $1,
                updated_at = NOW()
            WHERE id = $2
              AND status = 'AVAILABLE'
              AND active_delivery_id IS NULL
            `,
            [deliveryId, driverId],
        );

        if (result.rowCount !== 1) {
            throw new DriverNotAvailableError(driverId);
        }
    }

    private async releaseDriver(
        client: PoolClient,
        driverId: string,
        deliveryId: string,
    ): Promise<void> {
        const result = await client.query(
            `
            UPDATE drivers
            SET
                status = 'AVAILABLE',
                active_delivery_id = NULL,
                updated_at = NOW()
            WHERE id = $1
              AND status = 'ON_DELIVERY'
              AND active_delivery_id = $2
            `,
            [driverId, deliveryId],
        );

        if (result.rowCount !== 1) {
            throw new DriverReservationConflictError(
                driverId,
                deliveryId,
            );
        }
    }

    private async persistDelivery(
        client: PoolClient,
        delivery: Delivery,
        expectedRevision: number,
    ): Promise<void> {
        const result = await client.query(
            `
            UPDATE deliveries
            SET
                driver_id = $1,
                status = $2,
                assignment_version = $3,
                assignment_at = $4,
                revision = $5,
                updated_at = $6
            WHERE id = $7
              AND revision = $8
            `,
            [
                delivery.driverId,
                delivery.status,
                delivery.assignmentVersion,
                delivery.assignment?.assignedAt ?? null,
                delivery.revision,
                delivery.updatedAt,
                delivery.id,
                expectedRevision,
            ],
        );

        if (result.rowCount !== 1) {
            throw new DeliveryConcurrencyError(delivery.id);
        }
    }

    private async insertOutboxEvents(
        client: PoolClient,
        events: DeliveryDomainEvent[],
    ): Promise<void> {
        for (const event of events) {
            await client.query(
                `
                INSERT INTO outbox_events (
                    id,
                    aggregate_type,
                    aggregate_id,
                    event_type,
                    payload,
                    occurred_at
                )
                VALUES ($1, 'DELIVERY', $2, $3, $4::jsonb, $5)
                `,
                [
                    randomUUID(),
                    event.deliveryId,
                    event.type,
                    JSON.stringify(event),
                    event.occurredAt,
                ],
            );
        }
    }

    private toDomain(row: DeliveryRow): Delivery {
        const assignment = row.driver_id
            ? DeliveryAssignment.create({
                driverId: row.driver_id,
                version: AssignmentVersion.create(
                    row.assignment_version,
                ),
                assignedAt: row.assignment_at ?? row.updated_at,
            })
            : null;

        return Delivery.reconstitute({
            id: row.id,
            orderId: row.order_id,
            status: row.status,
            assignment,
            assignmentVersion: AssignmentVersion.create(
                row.assignment_version,
            ),
            revision: row.revision,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
        });
    }
}
