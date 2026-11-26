CREATE TABLE drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL UNIQUE REFERENCES users(id),

    status driver_status NOT NULL DEFAULT 'PENDING',
    availability driver_availability NOT NULL DEFAULT 'OFFLINE',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TYPE vehicle_type AS ENUM (
    'BICYCLE',
    'MOTORCYCLE',
    'CAR',
    'VAN',
    'TRUCK'
);

CREATE TABLE driver_vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,

    type vehicle_type NOT NULL,

    make VARCHAR(100),
    model VARCHAR(100),
    year SMALLINT,
    color VARCHAR(50),

    license_plate VARCHAR(30),
    plate_jurisdiction VARCHAR(100),

    is_active BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (plate_jurisdiction, license_plate)
);

CREATE INDEX driver_vehicles_driver_idx
ON driver_vehicles (driver_id);

CREATE UNIQUE INDEX driver_one_active_vehicle_idx
ON driver_vehicles (driver_id)
WHERE is_active = TRUE;

CREATE TYPE verification_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'EXPIRED'
);

CREATE TABLE driver_licenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,

    license_class VARCHAR(30) NOT NULL,
    issuing_jurisdiction VARCHAR(100) NOT NULL,

    -- Store encrypted license number, not plaintext.
    license_number_encrypted BYTEA NOT NULL,
    license_number_last4 VARCHAR(4),

    issued_at DATE,
    expires_at DATE NOT NULL,

    document_key TEXT,

    verification_status verification_status NOT NULL DEFAULT 'PENDING',

    verified_at TIMESTAMPTZ,
    verified_by UUID REFERENCES users(id),

    is_current BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX driver_licenses_driver_idx
ON driver_licenses (driver_id);

CREATE UNIQUE INDEX driver_one_current_license_idx
ON driver_licenses (driver_id)
WHERE is_current = TRUE;