import type WebSocket from "ws";

export class ConnectionManager {
    private readonly connections = new Map<string, WebSocket>();

    add(driverId: string, socket: WebSocket): void {
        const existing = this.connections.get(driverId);

        if (existing && existing !== socket) {
            existing.close(4001, "Replaced by a newer connection");
        }

        this.connections.set(driverId, socket);
    }

    remove(driverId: string, socket: WebSocket): void {
        if (this.connections.get(driverId) === socket) {
            this.connections.delete(driverId);
        }
    }

    get(driverId: string): WebSocket | undefined {
        return this.connections.get(driverId);
    }

    isConnected(driverId: string): boolean {
        return this.connections.has(driverId);
    }

    get size(): number {
        return this.connections.size;
    }
}
