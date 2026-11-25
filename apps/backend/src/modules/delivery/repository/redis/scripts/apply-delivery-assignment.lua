-- KEYS[1] = delivery assignment-version key
-- KEYS[2] = previous driver's active-delivery key, or noop key
-- KEYS[3] = new driver's active-delivery key, or noop key
--
-- ARGV[1] = incoming assignment version
-- ARGV[2] = previous driver ID, or ""
-- ARGV[3] = previous assignment version
-- ARGV[4] = new driver ID, or ""
-- ARGV[5] = delivery ID
-- ARGV[6] = JSON mapping value

local incomingVersion = tonumber(ARGV[1])
local previousDriverId = ARGV[2]
local previousVersion = tonumber(ARGV[3])
local newDriverId = ARGV[4]
local deliveryId = ARGV[5]
local mappingValue = ARGV[6]

local currentVersion = tonumber(redis.call("GET", KEYS[1]) or "-1")

-- Ignore duplicate and stale events.
if incomingVersion <= currentVersion then
    return 0
end

-- Check the new driver's existing mapping before making changes.
-- Never overwrite another delivery's active assignment.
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

-- Clear the previous mapping only if it still belongs to
-- this delivery and its version is not newer than expected.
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

-- Create the new mapping, if this operation assigns a driver.
if newDriverId ~= "" then
    redis.call("SET", KEYS[3], mappingValue)
end

-- Advance the version even when the operation removes a mapping.
redis.call("SET", KEYS[1], incomingVersion)

return 1