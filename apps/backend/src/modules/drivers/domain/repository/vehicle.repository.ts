import type { Vehicle } from "../entities/vehicle.ts";

export interface CreateVehicleInput {
    driverId: string;
    type: Vehicle["type"];
    make?: string | null;
    model?: string | null;
    year?: number | null;
    color?: string | null;
    licensePlate?: string | null;
    plateJurisdiction?: string | null;
}

export interface VehicleRepository {
    create(input: CreateVehicleInput): Promise<Vehicle>;

    findById(vehicleId: string): Promise<Vehicle | null>;

    findByDriverId(driverId: string): Promise<Vehicle[]>;

    findActiveByDriverId(driverId: string): Promise<Vehicle | null>;

    update(
        vehicleId: string,
        input: Partial<CreateVehicleInput>
    ): Promise<Vehicle | null>;

    setActive(
        driverId: string,
        vehicleId: string
    ): Promise<Vehicle | null>;
}