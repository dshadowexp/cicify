export interface DispatchOfferCreatedPayload {
  offerId: string;
  dispatchSessionId: string;
  deliveryId: string;
  driverId: string;
  expiresAt: string;
}

export interface DispatchRetryRequestedPayload {
  dispatchSessionId: string;
}