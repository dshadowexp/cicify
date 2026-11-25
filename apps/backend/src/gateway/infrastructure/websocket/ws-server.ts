import { randomUUID } from "crypto";
import type { Duplex } from "stream";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import type { Principal } from "@cicify/shared-types";
import { ConnectionManager } from "../../application/connection-manager.ts";
import { verifyToken } from "@common/utils/verify-token.ts";
import type { DriverSession } from "@modules/location/index.ts";
import { createDriverSession } from "@modules/location/application/create-driver-session.ts";
import type { RedisClientType } from "redis";
import { sleep } from "@cicify/utils";
import { canSubscribeToOrder } from "@modules/orders/index.ts";
import { canSubscribeToDelivery } from "@modules/delivery/index.ts";
import type { GatewayConnection, GatewayMessage } from "../../domain/gateway-connection.ts";
import { RATE_LIMIT } from "../../constants.ts";
import { locationSchema } from "@common/index.ts";
import type { LocationIngestion } from "@modules/location/application/location-ingestion.ts";

export interface WebSocketServerGatewayDependencies {
    gatewayId: string, 
    redis: RedisClientType,  
    redisSub: RedisClientType,
    location: LocationIngestion
}

export class WebSocketServerGateway {
    private draining: boolean = false;
    private heartbeat?: NodeJS.Timeout;

    private readonly server: Server;
    private readonly wss: WebSocketServer;
    private readonly connections: ConnectionManager;

    private readonly deps: WebSocketServerGatewayDependencies;

    constructor(deps: WebSocketServerGatewayDependencies) {
        this.deps = deps;

        this.connections = new ConnectionManager(this.deps.redisSub);

        this.server = createServer((req, res) => {
            if (req.url === "/healthz")
                return void res.writeHead(200).end("ok");
            if (req.url === "/readyz")
                return void res.writeHead(this.draining ? 503 : 200).end();
            res.writeHead(404).end();
        });

        this.wss = new WebSocketServer({
            noServer: true,
            maxPayload: 8 * 1024,
            perMessageDeflate: false,
            handleProtocols: (protocols) => (protocols.has("bearer") ? "bearer" : false)
        });

        this.server.on("upgrade", async (request, socket, head) => {
            socket.on("error", () => socket.destroy());

            if (this.draining)
                return this.reject(socket, 503, "Service Unavailable");
            if ((new URL(request.url ?? "/", "http://x")).pathname !== "/ws")
                return this.reject(socket, 404, "Not Found");

            const protos = String(request.headers["sec-websocket-protocol"] ?? "").split(",").map((s) => s.trim());
            const token = protos[0] === "bearer" ? protos[1] : undefined;
            if (!token)
                return this.reject(socket, 401, "Unauthorized");

            let principal: Principal | null;
            try {
                principal = await verifyToken(token);
            } catch {
                return this.reject(socket, 401, "Unauthorized");
            }

            if (!principal)
                return this.reject(socket, 401, "Unauthorized");
            if (socket.destroyed)
                return;

            let driver: DriverSession | undefined;
            if (principal.role === "driver") {
                try {
                    driver = await createDriverSession(this.deps.redisSub, principal.userId);
                } catch (error) {
                    return this.reject(socket, 503, "Service Unavailable");
                }
                
                if (socket.destroyed)
                    return;
            }

            this.wss.handleUpgrade(request, socket, head, (ws) => {
                this.wss.emit("connection", ws, principal, driver);
            });
        });

        this.wss.on("connection", (socket: WebSocket, principal: Principal) => {
            void this.handleConnection(socket, principal);
        });
    }

    listen(port: number): void {
        this.server.listen(port, () => {
            this.startHeartbeat();
            console.log(`ws-gateway listening on: ${port}`);
        });
    }

    async shutdown(): Promise<void> {
        if (this.draining)
            return;

        this.draining = true;
        const spreadMs = 10_000;
        clearInterval(this.heartbeat);
        this.server.close();
        await sleep(5_000);
        
        const all = [...this.connections.all()];
        all.forEach((c, i) => setTimeout(() => {
            c.socket.close(1001, "Server shutting down");
        }, (i / all.length) * spreadMs));
        await sleep(spreadMs + 1_000);

        await new Promise<void>((resolve, reject) => {
            this.wss.close((error) => {
                if (error) reject(error);
                else resolve();
            });
        });
    }

    private async handleConnection(socket: WebSocket, principal: Principal, driver?: DriverSession): Promise<void> {
        const connectionId = randomUUID();
        const connection = this.connections.add(connectionId, this.deps.gatewayId, principal, socket, driver);

        if (connection.principal.exp) {
            const t = setTimeout(
                () => socket.close(4401, "token expired"), // client refreshes token and reconnects
                Math.max(0, connection.principal.exp - Date.now()),
            );
            t.unref();
            socket.on("close", () => clearTimeout(t));
        }

        socket.on("message", (raw, isBinary) => {
            connection.isAlive = true;
            const now = Date.now();

            if (now > connection.rlResetAt) {
                connection.rlCount = 0;
                connection.rlResetAt = now + RATE_LIMIT.windowMs;
            }

            if (++connection.rlCount > RATE_LIMIT.max)
                return this.sendError(connection.id, `1008`);

            if (isBinary)
                return;

            let msg: GatewayMessage;
            try {
                msg = JSON.parse(raw.toString()) as GatewayMessage;
            } catch (error) {
                return this.sendError(connection.id, "INVALID_JSON");;
            }

            if (
                !msg ||
                typeof msg.type !== "string" ||
                typeof msg.payload !== "object" ||
                msg.payload === null
            ) {
                this.sendError(connectionId, "INVALID_MESSAGE");
                return;
            }

            void this.routeMessage(connection.id, msg);
        });

        socket.on("pong", () => { 
            connection.isAlive = true; 
        });

        socket.on("close", () => {
            const r = this.connections.remove(connectionId);
            r?.lastSubscriptions.forEach((t) => void this.connections.releaseTopic(t));
        });

        socket.on("error", (error) => {
            console.error("User WebSocket error", {
                principal,
                error,
            });
            socket.terminate();
        });

        socket.send(JSON.stringify({
            type: "connection.ready",
            payload: { connectionId },
            timestamp: Date.now()
        }));

        await this.connections.subscribe(connectionId, `user:${principal.userId}`);
    }

    private async routeMessage(connectionId: string, message: GatewayMessage) {
        try {
            switch (message.type) {
                case "order.subscribe": {
                    const payload = message.payload as { orderId?: string; };

                    if (!payload.orderId) {
                        this.sendError(connectionId, "ORDER_ID_REQUIRED");
                        return;
                    }

                    const connection = this.connections.get(connectionId);
                    if (!connection)
                        return;

                    if (!(await canSubscribeToOrder(connection?.principal, payload.orderId)))
                        return;

                    await this.connections.subscribe(connectionId, `order:${payload.orderId}`);

                    return;
                }   

                case "delivery.subscribe": {
                    const payload = message.payload as { deliveryId?: string; };

                    if (!payload.deliveryId) {
                        this.sendError(connectionId, "DELIVERY_ID_REQUIRED");
                        return;
                    }

                    const connection = this.connections.get(connectionId);
                    if (!connection)
                        return;

                    if (!(await canSubscribeToDelivery(connection?.principal, payload.deliveryId)))
                        return;
                    
                    await this.connections.subscribe(connectionId, `delivery:${payload.deliveryId}`);

                    return;
                }

                case "order.unsubscribe": {
                    const payload = message.payload as { orderId?: string; };

                    if (!payload.orderId) {
                        this.sendError(connectionId, "ORDER_ID_REQUIRED");
                        return;
                    }
                    
                    await this.connections.unsubscribe(connectionId, `order:${payload.orderId}`);

                    // async unsubscribe(connectionId: string, topic: SubscriptionTopic): Promise<void> {
                    //         const lastLocalSubscriber =
                    //         this.deps.connections.unsubscribe(connectionId, topic);
                    
                    //         if (lastLocalSubscriber) {
                    //             await this.deps.subscriptions.removeGateway(topic, this.deps.gatewayId);
                    //         }
                    //     }

                    return;
                }

                case "delivery.unsubscribe": {
                    const payload = message.payload as { deliveryId?: string; };

                    if (!payload.deliveryId) {
                        this.sendError(connectionId, "DELIVERY_ID_REQUIRED");
                        return;
                    }

                    await this.connections.unsubscribe(connectionId, `delivery:${payload.deliveryId}`);

                    return;
                }

                case "driver.location": {
                    const connection = this.connections.get(connectionId);
                    if (!connection) 
                        return;
                    
                    if (connection.principal.role !== "driver" || !connection.driver) {
                        this.sendError(connection.id, "DRIVER_ONLY_MESSAGE");
                        return;
                    }

                    const parsed = locationSchema.safeParse(message.payload);

                    if (!parsed.success)
                        return;

                    this.deps.location.ingest(connection.driver, parsed.data, message.timestamp)
                    return;
                }

                case "ping": {
                    this.connections.send(connectionId, {
                        type: "pong",
                        payload: {},
                        timestamp: Date.now(),
                    });

                    break;
                }

                default:
                    this.sendError(connectionId, "UNKNOWN_MESSAGE_TYPE");
            }
        } catch (error) {
            this.sendError(connectionId, "INTERNAL_ERROR");;
        }
    }

    private startHeartbeat() {
        this.heartbeat = setInterval(() => {
            for (const conn of this.connections.all()) {
                if (!conn.isAlive) {
                    conn.socket.terminate(); // triggers "close" -> cleanup
                    continue;
                }
                conn.isAlive = false;
                try { conn.socket.ping(); } catch { conn.socket.terminate(); }

                if (conn.driver) void this.refreshPresence(conn); // keep TTL alive
            }
        }, 30_000);
        this.heartbeat.unref();
    }

    private refreshPresence(conn: GatewayConnection) {
        return this.deps.redis
            .set(`presence:driver:${conn.principal.userId}`, this.deps.gatewayId, { EX: 60 })
            .catch(() => {});
    }

    private reject(socket: Duplex, code: number, msg: string) {
        socket.write(`HTTP/1.1 ${code} ${msg}\r\nConnection: close\r\n\r\n`);
        socket.destroy();
    }

    private sendError(connectionId: string, code: string): void {
        this.connections.send(connectionId, {
            type: "error",
            payload: { code },
            timestamp: Date.now(),
        });
    }
}