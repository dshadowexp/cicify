export interface DriverOfferMessage {
    offerId: string;
    dispatchSessionId: string;
    deliveryId: string;
    driverId: string;
    expiresAt: Date;
}

export interface OfferDelivery {
    sendOffer(message: DriverOfferMessage): Promise<void>;
}