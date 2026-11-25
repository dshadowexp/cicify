export const UPDATE_LOCATION_SCRIPT = `
local driverKey = KEYS[1]
local updatedKey = KEYS[2]
local newCellKey = KEYS[3]

local driverId = ARGV[1]
local incomingSeq = tonumber(ARGV[2])
local newCell = ARGV[9]
local now = tonumber(ARGV[10])
local cellPrefix = ARGV[11]

-- Reject stale or invalid sequence numbers.
if not incomingSeq then
    return 0
end

local storedSeq = redis.call('HGET', driverKey, 'seq')

if storedSeq then
    local currentSeq = tonumber(storedSeq)

    if not currentSeq or incomingSeq <= currentSeq then
        return 0
    end
end

-- Update cell membership if the driver moved to another cell.
local oldCell = redis.call('HGET', driverKey, 'cell')

if oldCell and oldCell ~= newCell then
    redis.call('SREM', cellPrefix .. oldCell, driverId)
end

if oldCell ~= newCell then
    redis.call('SADD', newCellKey, driverId)
end

-- Persist the accepted location.
redis.call(
    'HSET',
    driverKey,
    'lat', ARGV[3],
    'lng', ARGV[4],
    'heading', ARGV[5],
    'speed', ARGV[6],
    'acc', ARGV[7],
    'seq', ARGV[2],
    'ts', ARGV[8],
    'cell', newCell
)

-- Update the driver's last-update timestamp.
redis.call('ZADD', updatedKey, now, driverId)

return 1
`;