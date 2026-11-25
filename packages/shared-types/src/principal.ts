export type ROLE = "customer" | "merchant" | "driver";

export type Principal = { 
    userId: string; 
    role: ROLE;
    exp?: number;
}