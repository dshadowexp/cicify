// import type { Postgres } from "@infra/postgres/client.ts";
// import type { DeliveryAssignmentRepository } from "../domain/repository/driver-assignment.repository.ts";

// export class PgDeliveryAssignmentRepository implements DeliveryAssignmentRepository {
//     constructor(private readonly database: Postgres) {}

//     async assignDriver(command: AssignDriverCommand): Promise<AssignDriverResult> {
//         return this.database.transaction(async (client) => {
//             // 1. Check whether this command has already succeeded.
//             const receipt = await this.findReceipt(
//                 client,
//                 command.idempotencyKey,
//             );

//             if (receipt) {
//                 if (
//                     receipt.command_type !== "ASSIGN_DRIVER" ||
//                     receipt.request_hash !== command.requestHash
//                 ) {
//                     throw new IdempotencyConflictError(
//                         command.idempotencyKey,
//                     );
//                 }

//                 const delivery = await this.findDelivery(
//                     client,
//                     receipt.result.deliveryId,
//                 );

//                 if (!delivery) {
//                     throw new Error(
//                         "Idempotency receipt references a missing delivery",
//                     );
//                 }

//                 return {
//                     delivery,
//                     events: [],
//                     replayed: true,
//                 };
//             }

//             // 2. Lock the delivery row.
//             const deliveryResult = await client.query<DeliveryRow>(
//                 `
//                 SELECT *
//                 FROM deliveries
//                 WHERE id = $1
//                 FOR UPDATE
//                 `,
//                 [command.deliveryId],
//             );

//             const row = deliveryResult.rows[0];

//             if (!row) {
//                 throw new DeliveryNotFoundError(command.deliveryId);
//             }

//             if (row.revision !== command.expectedRevision) {
//                 throw new DeliveryConcurrencyError(command.deliveryId);
//             }

//             // 3. Lock the driver row.
//             const driverResult = await client.query<{
//                 id: string;
//                 status: string;
//                 active_delivery_id: string | null;
//             }>(
//                 `
//                 SELECT id, status, active_delivery_id
//                 FROM drivers
//                 WHERE id = $1
//                 FOR UPDATE
//                 `,
//                 [command.driverId],
//             );

//             const driver = driverResult.rows[0];

//             if (
//                 !driver ||
//                 driver.status !== "AVAILABLE" ||
//                 driver.active_delivery_id !== null
//             ) {
//                 throw new DriverNotAvailableError(command.driverId);
//             }

//             // 4. Reconstitute and enforce domain invariants.
//             const aggregate = this.toDomain(row);

//             const event = aggregate.assignDriver(
//                 command.driverId,
//                 new Date(),
//             );

//             // 5. Persist the delivery using its expected revision.
//             const updateResult = await client.query(
//                 `
//                 UPDATE deliveries
//                 SET
//                     driver_id = $1,
//                     status = 'ASSIGNED',
//                     assignment_version = $2,
//                     assignment_at = $3,
//                     revision = $4,
//                     updated_at = $5
//                 WHERE id = $6
//                   AND revision = $7
//                 `,
//                 [
//                     aggregate.driverId,
//                     aggregate.assignmentVersion,
//                     aggregate.assignment?.assignedAt,
//                     aggregate.revision,
//                     aggregate.updatedAt,
//                     aggregate.id,
//                     command.expectedRevision,
//                 ],
//             );

//             if (updateResult.rowCount !== 1) {
//                 throw new DeliveryConcurrencyError(command.deliveryId);
//             }

//             // 6. Reserve the driver.
//             const reservationResult = await client.query(
//                 `
//                 UPDATE drivers
//                 SET
//                     status = 'ON_DELIVERY',
//                     active_delivery_id = $1,
//                     updated_at = NOW()
//                 WHERE id = $2
//                   AND status = 'AVAILABLE'
//                   AND active_delivery_id IS NULL
//                 `,
//                 [command.deliveryId, command.driverId],
//             );

//             if (reservationResult.rowCount !== 1) {
//                 throw new DriverNotAvailableError(command.driverId);
//             }

//             // 7. Persist the domain event in the same transaction.
//             await this.insertOutboxEvent(client, event);

//             // 8. Save the idempotency receipt.
//             await client.query(
//                 `
//                 INSERT INTO command_receipts (
//                     idempotency_key,
//                     command_type,
//                     request_hash,
//                     result
//                 )
//                 VALUES ($1, $2, $3, $4::jsonb)
//                 `,
//                 [
//                     command.idempotencyKey,
//                     "ASSIGN_DRIVER",
//                     command.requestHash,
//                     JSON.stringify({
//                         deliveryId: aggregate.id,
//                         driverId: command.driverId,
//                         assignmentVersion: aggregate.assignmentVersion,
//                     }),
//                 ],
//             );

//             return {
//                 delivery: aggregate,
//                 events: [event],
//                 replayed: false,
//             };
//         });
//     }

//     private async findReceipt(
//         client: PoolClient,
//         key: string,
//     ): Promise<ReceiptRow | null> {
//         const result = await client.query<ReceiptRow>(
//             `
//             SELECT command_type, request_hash, result
//             FROM command_receipts
//             WHERE idempotency_key = $1
//             `,
//             [key],
//         );

//         return result.rows[0] ?? null;
//     }

//     private async findDelivery(
//         client: PoolClient,
//         id: string,
//     ): Promise<Delivery | null> {
//         const result = await client.query<DeliveryRow>(
//             `SELECT * FROM deliveries WHERE id = $1`,
//             [id],
//         );

//         const row = result.rows[0];

//         return row ? this.toDomain(row) : null;
//     }

//     private toDomain(row: DeliveryRow): Delivery {
//         const assignment = row.driver_id
//             ? DeliveryAssignment.create({
//                 driverId: row.driver_id,
//                 version: AssignmentVersion.create(
//                     row.assignment_version,
//                 ),
//                 assignedAt: row.assignment_at ?? row.updated_at,
//             })
//             : null;

//         return Delivery.reconstitute({
//             id: row.id,
//             orderId: row.order_id,
//             status: row.status,
//             assignment,
//             assignmentVersion: AssignmentVersion.create(
//                 row.assignment_version,
//             ),
//             revision: row.revision,
//             createdAt: row.created_at,
//             updatedAt: row.updated_at,
//         });
//     }

//     private async insertOutboxEvent(
//         client: PoolClient,
//         event: DeliveryDomainEvent,
//     ): Promise<void> {
//         await client.query(
//             `
//             INSERT INTO outbox_events (
//                 id,
//                 aggregate_type,
//                 aggregate_id,
//                 event_type,
//                 payload,
//                 occurred_at
//             )
//             VALUES ($1, 'DELIVERY', $2, $3, $4::jsonb, $5)
//             `,
//             [
//                 randomUUID(),
//                 event.deliveryId,
//                 event.type,
//                 JSON.stringify(event),
//                 event.occurredAt,
//             ],
//         );
//     }
// }