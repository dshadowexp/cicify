import { randomUUID } from "node:crypto";

import type { RedisClientType } from "redis";
import { WebSocketServerGateway } from "./infrastructure/websocket/ws-server.ts";


export function createGatewayModule(redisPub: RedisClientType, redisSub: RedisClientType) {
    const gatewayId = process.env.GATEWAY_INSTANCE_ID ?? randomUUID();

    const gatewayInstance = new WebSocketServerGateway(gatewayId, redisPub, redisSub);

}