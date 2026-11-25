export const REMOVE_STALE_SCRIPT = `
local driverKey = KEYS[1]
local updatedKey = KEYS[2]

local driverId = ARGV[1]
local cutoff = tonumber(ARGV[2])
local cellPrefix = ARGV[3]

-- Read the driver's latest update timestamp.
local lastUpdated = redis.call(
    'ZSCORE',
    updatedKey,
    driverId
)

-- Nothing to remove if the driver is no longer tracked.
if not lastUpdated then
    return 0
end

-- The driver has sent a fresh location update.
if tonumber(lastUpdated) > cutoff then
    return 0
end

-- Remove the driver from their previous H3 cell.
local cell = redis.call(
    'HGET',
    driverKey,
    'cell'
)

if cell then
    redis.call(
        'SREM',
        cellPrefix .. cell,
        driverId
    )
end

-- Remove the driver's location and freshness index.
redis.call('DEL', driverKey)
redis.call('ZREM', updatedKey, driverId)

return 1
`;