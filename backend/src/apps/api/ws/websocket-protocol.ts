export type ClientMessage =
    | {
        type: "location.update";
        payload: {
            rideId: string;
        };
    }
    | {
        type: "ride.unsubscribe";
        payload: {
            rideId: string;
        };
    }
    | {
        type: "ping";
    };

export interface ServerMessage {
    type: string;
    payload: Record<string, unknown>;
    timestamp: string;
}