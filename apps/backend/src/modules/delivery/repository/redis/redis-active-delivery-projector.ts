import type { RedisClientType } from "redis";

export interface DeliveryAssignmentProjection {
    deliveryId: string;
    assignmentVersion: number;
    previousDriverId: string | null;
    previousAssignmentVersion: number | null;
    newDriverId: string | null;
}

const APPLY_ASSIGNMENT_SCRIPT = `
local incomingVersion = tonumber(ARGV[1])
local previousDriverId = ARGV[2]
local previousVersion = tonumber(ARGV[3])
local newDriverId = ARGV[4]
local deliveryId = ARGV[5]
local mappingValue = ARGV[6]

local currentVersion = tonumber(redis.call("GET", KEYS[1]) or "-1")

if incomingVersion <= currentVersion then
    return 0
end

if newDriverId ~= "" then
    local existing = redis.call("GET", KEYS[3])

    if existing then
        local decoded = cjson.decode(existing)

        if decoded.deliveryId ~= deliveryId then
            return -1
        end

        if tonumber(decoded.assignmentVersion) > incomingVersion then
            return -2
        end
    end
end

if previousDriverId ~= "" then
    local previous = redis.call("GET", KEYS[2])

    if previous then
        local decoded = cjson.decode(previous)

        if decoded.deliveryId == deliveryId
            and tonumber(decoded.assignmentVersion) == previousVersion then
            redis.call("DEL", KEYS[2])
        end
    end
end

if newDriverId ~= "" then
    redis.call("SET", KEYS[3], mappingValue)
end

redis.call("SET", KEYS[1], incomingVersion)

return 1
`;

export class RedisActiveDeliveryProjector {
    constructor(
        private readonly redis: RedisClientType,
    ) {}

    async apply(
        projection: DeliveryAssignmentProjection,
    ): Promise<void> {
        const {
            deliveryId,
            assignmentVersion,
            previousDriverId,
            previousAssignmentVersion,
            newDriverId,
        } = projection;

        const previousKey = previousDriverId
            ? this.driverKey(previousDriverId)
            : "__noop__";

        const newKey = newDriverId
            ? this.driverKey(newDriverId)
            : "__noop__";

        const mappingValue = newDriverId
            ? JSON.stringify({
                deliveryId,
                assignmentVersion,
            })
            : "";

        const result = await this.redis.eval(
            APPLY_ASSIGNMENT_SCRIPT,
            {
                keys: [
                    this.versionKey(deliveryId),
                    previousKey,
                    newKey,
                ],
                arguments: [
                    String(assignmentVersion),
                    previousDriverId ?? "",
                    String(previousAssignmentVersion ?? 0),
                    newDriverId ?? "",
                    deliveryId,
                    mappingValue,
                ],
            },
        );

        const code = Number(result);

        if (code === -1) {
            throw new Error(
                `Driver projection conflict for delivery ${deliveryId}`,
            );
        }

        if (code === -2) {
            throw new Error(
                `Newer driver mapping exists for delivery ${deliveryId}`,
            );
        }

        if (code !== 0 && code !== 1) {
            throw new Error(
                `Unexpected Redis projection result: ${code}`,
            );
        }
    }

    private driverKey(driverId: string): string {
        return `driver:${driverId}:active-delivery`;
    }

    private versionKey(deliveryId: string): string {
        return `delivery:${deliveryId}:assignment-version`;
    }
}