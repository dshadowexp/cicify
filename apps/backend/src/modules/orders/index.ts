import type { Principal } from "@cicify/shared-types";

export async function canSubscribeToOrder(principal: Principal, orderId: string): Promise<boolean> {
    return true;
}