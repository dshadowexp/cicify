import { schemas, type ClientEvent, type ServerEvent, type Payload, type Envelope } from './events.ts';

type Opts = {
    url: string;
    getToken: () => Promise<string>;        // refreshed on every (re)connect
    WebSocketImpl?: typeof WebSocket;       // optional override
    onStateChange?: (s: State) => void;
    onReconnect?: () => void;               // refetch REST state here
};
type State = 'connecting' | 'open' | 'closed';
type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };

export class RealtimeClient {
    private ws?: WebSocket;
    private state: State = 'closed';
    private attempt = 0;
    private stopped = true;
    private seq = 0;
    private pending = new Map<string, Pending>();
    private listeners = new Map<string, Set<(d: any) => void>>();
    private rooms = new Map<string, { t: ClientEvent; d: unknown }>(); // re-sent on reconnect
    private queue: string[] = [];
    private hasConnectedBefore = false;
    private opts: Opts;

    constructor(opts: Opts) {
        this.opts = opts;
    }

    connect() {
        this.stopped = false;
        void this.open();
    }

    close() {
        this.stopped = true;
        this.ws?.close(1000);
        this.pending.forEach((p) => { clearTimeout(p.timer); p.reject(new Error('closed')); });
        this.pending.clear();
    }

    private async open() {
        this.setState('connecting');
        try {
            const token = await this.opts.getToken();
            const WS = this.opts.WebSocketImpl ?? WebSocket;
            const ws = new WS(`${this.opts.url}?token=${encodeURIComponent(token)}`);
            this.ws = ws;

            ws.onopen = () => {
                this.attempt = 0;
                this.setState('open');
                this.rooms.forEach((m) => this.sendRaw(m.t, m.d));       // re-subscribe
                this.queue.splice(0).forEach((s) => ws.send(s));         // flush
                if (this.hasConnectedBefore) this.opts.onReconnect?.();
                this.hasConnectedBefore = true;
            };
            ws.onmessage = (e) => this.handle(String(e.data));
            ws.onclose = () => this.scheduleReconnect();
            ws.onerror = () => ws.close();
        } catch {
        this.scheduleReconnect();
        }
    }

    private scheduleReconnect() {
        this.setState('closed');
        if (this.stopped) return;
        const base = Math.min(30_000, 500 * 2 ** this.attempt++);
        const delay = Math.random() * base; // full jitter
        setTimeout(() => !this.stopped && this.open(), delay);
    }

    private handle(raw: string) {
        let msg: Envelope;
        try { msg = JSON.parse(raw); } catch { return; }

        if (msg.t === 'ack' && msg.id) {
            const p = this.pending.get(msg.id);
            if (p) { clearTimeout(p.timer); this.pending.delete(msg.id); p.resolve(msg.d); }
            return;
        }
        if (msg.t === 'error') {
        if (msg.id) {
            const p = this.pending.get(msg.id);
            if (p) { clearTimeout(p.timer); this.pending.delete(msg.id); p.reject(new Error(String(msg.d))); }
        }
        return;
        }
        const schema = (schemas as Record<string, any>)[msg.t];
        if (!schema) return;
        const parsed = schema.safeParse(msg.d);
        if (parsed.success) this.listeners.get(msg.t)?.forEach((fn) => fn(parsed.data));
    }

    // ---- public API ----

    on<K extends ServerEvent>(t: K, fn: (d: Payload<K>) => void) {
        if (!this.listeners.has(t)) this.listeners.set(t, new Set());
        this.listeners.get(t)!.add(fn);
        return () => this.listeners.get(t)!.delete(fn);
    }

    /** fire-and-forget (e.g. driver:location); dropped if offline */
    emit<K extends ClientEvent>(t: K, d: Payload<K>) {
        this.sendRaw(t, d, { queue: false });
    }

    /** request/ack (e.g. dispatch:respond) */
    request<K extends ClientEvent>(t: K, d: Payload<K>, timeoutMs = 5000) {
        return new Promise((resolve, reject) => {
            const id = String(++this.seq);
            const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('timeout')); }, timeoutMs);
            this.pending.set(id, { resolve, reject, timer });
            this.sendRaw(t, d, { id, queue: true });
        });
    }

    subscribeOrder(orderId: string) {
        const key = `order:${orderId}`;
        this.rooms.set(key, { t: 'order:subscribe', d: { orderId } });
        this.sendRaw('order:subscribe', { orderId }, { queue: false });
        return () => {
            this.rooms.delete(key);
            this.sendRaw('order:unsubscribe', { orderId }, { queue: false });
        };
    }

    private sendRaw(t: string, d: unknown, o: { id?: string; queue?: boolean } = {}) {
        const s = JSON.stringify({ t, d, id: o.id });
        if (this.ws?.readyState === 1) this.ws.send(s);
        else if (o.queue) this.queue.push(s);
    }

    private setState(s: State) { this.state = s; this.opts.onStateChange?.(s); }
}