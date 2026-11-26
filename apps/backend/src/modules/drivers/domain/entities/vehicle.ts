type VehicleType =    
    | 'BICYCLE'
    | 'MOTORCYCLE'
    | 'CAR'
    | 'VAN'
    | 'TRUCK';

export interface Vehicle {
    id: string;
    driverId: string;

    type: VehicleType;

    make: string | null;
    model: string | null;
    year: number | null;
    color: string | null;

    licensePlate: string | null;
    plateJurisdiction: string | null;

    isActive: boolean;

    createdAt: Date;
    updatedAt: Date;
}