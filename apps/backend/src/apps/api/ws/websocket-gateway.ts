
import { createServer, type IncomingMessage } from "node:http";
import { WebSocketServer, WebSocket, type RawData } from "ws";

import { ConnectionManager } from "./connection-manager.ts";
import type { ApiAuthenticator } from "../authenticator.ts";

export class WebSocketGateway {
    private readonly authenticator?: ApiAuthenticator;
    private readonly server = createServer();
    private readonly wss = new WebSocketServer({
        noServer: true,
        maxPayload: 8 * 1024,
    });

    private readonly connections = new ConnectionManager();

    constructor(
        authenticator: ApiAuthenticator
    ) {
        this.authenticator = authenticator;

        this.server.on("upgrade", (request, socket, head) => {
            if (request.url !== "/ws/locations") {
                socket.destroy();
                return;
            }

            this.wss.handleUpgrade(request, socket, head, (ws) => {
                this.wss.emit("connection", ws, request);
            });
        });

        this.wss.on("connection", (socket, request) => {
            void this.handleConnection(socket, request);
        });
    }

    listen(port: number): Promise<void> {
        return new Promise((resolve) => {
            this.server.listen(port, resolve);
        });
    }

    async close(): Promise<void> {
        for (const socket of this.wss.clients) {
            socket.close(1001, "Server shutting down");
        }

        await new Promise<void>((resolve, reject) => {
            this.wss.close((error) => {
                if (error) reject(error);
                else resolve();
            });
        });

        await new Promise<void>((resolve, reject) => {
            this.server.close((error) => {
                if (error) reject(error);
                else resolve();
            });
        });
    }

    private async handleConnection(socket: WebSocket, request: IncomingMessage): Promise<void> {
        try {
            const url = new URL(request.url ?? "/", "http://localhost");

            // Prefer an authorization header or a secure,
            // short-lived connection ticket over query tokens.
            const authorization = request.headers.authorization;

            if (!authorization?.startsWith("Bearer ")) {
                socket.close(4003, "Unauthorized");
                return;
            }

            const token = authorization.slice(7);
            const identity = await this.authenticator!.authenticate(token);

            if (!identity) {
                socket.close(4003, "Unauthorized");
                return;
            }

            const userId = identity.userId;

            this.connections.add(userId, socket);

            socket.on("message", (raw) => {
                void this.handleMessage(userId, socket, raw);
            });

            socket.on("close", () => {
                if (this.connections.get(userId) !== socket) return;

                this.connections.remove(userId, socket);
            });

            socket.on("error", (error) => {
                console.error("Driver WebSocket error", {
                    driverId: userId,
                    error,
                });
            });

            socket.send(JSON.stringify({
                type: "connection.ready",
                payload: { driverId: userId },
            }));
        } catch (error) {
            console.error("WebSocket connection failed", error);
            socket.close(1011, "Connection error");
        }
    }

    private async handleMessage(driverId: string, socket: WebSocket, raw: RawData): Promise<void> {
        try {
            const data = Array.isArray(raw)
                ? Buffer.concat(raw)
                : Buffer.isBuffer(raw)
                    ? raw
                    : Buffer.from(raw);
            const message = JSON.parse(data.toString("utf8"));//as LocationMessage;

            if (message.type !== "location.update") {
                socket.send(JSON.stringify({
                    type: "error",
                    code: "UNSUPPORTED_MESSAGE",
                }));
                return;
            }

            // await this.ingestion.accept(driverId,message.payload);

            socket.send(JSON.stringify({
                type: "location.ack",
                payload: {
                    sequence: message.payload.sequence,
                },
            }));
        } catch (error) {
            socket.send(JSON.stringify({
                type: "error",
                code: "INVALID_LOCATION",
            }));
        }
    }
}
