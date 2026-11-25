export const MAX_BUFFERED = 1024 * 1024; // drop consumers abouve 1MB
export const RATE_LIMIT = { max: 20, windowMs: 5_000 };
export const HEARTBEAT_MS = 30_000;