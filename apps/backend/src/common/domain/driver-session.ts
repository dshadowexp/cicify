export interface DriverSession {
    driverId: string;
    cell: string | null;
    lastTs: number;
    lastAcceptedAt: number;
    lastSequence: number;
    sampleAt: number;
    sampleLat: number;
    sampleLng: number;
    activeDeliveryId?: string | undefined;
}