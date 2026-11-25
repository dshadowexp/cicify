import { z } from 'zod';

export const OrderStatus = z.enum([
    'placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered', 'cancelled',
]);

export const schemas = {
    // client -> server
    'driver:location': z.object({ lat: z.number(), lng: z.number(), heading: z.number().optional(), ts: z.number() }),
    'driver:status': z.object({ status: z.enum(['online', 'offline', 'busy']) }),
    'dispatch:respond': z.object({ offerId: z.string(), accept: z.boolean() }),
    'order:subscribe': z.object({ orderId: z.string() }),
    'order:unsubscribe': z.object({ orderId: z.string() }),

    // server -> client
    'dispatch:offer': z.object({ offerId: z.string(), orderId: z.string(), pickup: z.any(), dropoff: z.any(), expiresAt: z.number() }),
    'order:status': z.object({ orderId: z.string(), status: OrderStatus, ts: z.number() }),
    'order:location': z.object({ orderId: z.string(), lat: z.number(), lng: z.number(), ts: z.number() }),
    'order:eta': z.object({ orderId: z.string(), etaSeconds: z.number() }),
} as const;

export type Schemas = typeof schemas;
export type EventName = keyof Schemas;
export type Payload<K extends EventName> = z.infer<Schemas[K]>;

export type ServerEvent = 'dispatch:offer' | 'order:status' | 'order:location' | 'order:eta';
export type ClientEvent = Exclude<EventName, ServerEvent>;

export type Envelope = { t: string; d: unknown; id?: string };