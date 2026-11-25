export const QUEUE_NAMES = {
    dispatch: "dispatch",
    notifications: "notifications",
    payments: "payments",
    orders: "orders",
    maintenance: "maintenance",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];