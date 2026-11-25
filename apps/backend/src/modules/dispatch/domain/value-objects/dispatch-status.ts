export const DispatchStatus = {
    SEARCHING: "SEARCHING",
    OFFERED: "OFFERED",
    ACCEPTING: "ACCEPTING",
    ASSIGNED: "ASSIGNED",
    EXHAUSTED: "EXHAUSTED",
    CANCELLED: "CANCELLED",
} as const;

export type DispatchStatus = (typeof DispatchStatus)[keyof typeof DispatchStatus];