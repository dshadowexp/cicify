import type { Principal } from "@cicify/shared-types";
import type { DriverSession } from "@modules/location/index.ts";

export type SubscriptionTopic =
    | `order:${string}`
    | `delivery:${string}`
    | `user:${string}`;

export interface GatewaySocket {
    readyState: number;
    bufferedAmount: number;
    send(data: string): void;
    close(code?: number, reason?: string): void;
    on(
        event: "message",
        listener: (data: Buffer) => void,
    ): void;
    on(event: "close", listener: () => void): void;
    on(
        event: "error",
        listener: (error: Error) => void,
    ): void;
    ping(): void;
    terminate(): void;
    on(event: "pong", listener: () => void): void;
}

export interface GatewayConnection {
    id: string;
    gatewayId: string;
    socket: GatewaySocket;
    principal: Principal;
    subscriptions: Set<SubscriptionTopic>;
    connectedAt: number;
    isAlive: boolean;
    rlCount: number;
    rlResetAt: number;
    driver?: DriverSession | undefined
}

export interface GatewayMessage<T = unknown> {
    type: string;
    payload: T;
    timestamp: number;
    eventId?: string;
}