CREATE TYPE dispatch_status AS ENUM (
    'SEARCHING',
    'OFFERED',
    'ACCEPTING',
    'ASSIGNED',
    'EXHAUSTED',
    'CANCELLED'
);

CREATE TYPE dispatch_offer_status AS ENUM (
    'PENDING',
    'ACCEPTING',
    'ACCEPTED',
    'REJECTED',
    'EXPIRED',
    'FAILED'
);

CREATE TABLE dispatch_sessions (
    id UUID PRIMARY KEY,
    delivery_id UUID NOT NULL UNIQUE,

    status dispatch_status NOT NULL DEFAULT 'SEARCHING',

    attempt INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,

    winner_offer_id UUID,

    revision INTEGER NOT NULL DEFAULT 0,

    tenant_id UUID NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (attempt >= 0),
    CHECK (max_attempts > 0)
);

CREATE TABLE dispatch_offers (
    id UUID PRIMARY KEY,
    dispatch_session_id UUID NOT NULL
        REFERENCES dispatch_sessions(id),

    delivery_id UUID NOT NULL,
    driver_id UUID NOT NULL,

    status dispatch_offer_status NOT NULL DEFAULT 'PENDING',

    offered_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    responded_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (expires_at > offered_at)
);

CREATE INDEX dispatch_sessions_status_idx
    ON dispatch_sessions (status, updated_at);

CREATE INDEX dispatch_offers_expiration_idx
    ON dispatch_offers (expires_at)
    WHERE status = 'PENDING';

CREATE INDEX dispatch_offers_driver_idx
    ON dispatch_offers (driver_id, status, offered_at DESC);

CREATE INDEX dispatch_offers_session_idx
    ON dispatch_offers (dispatch_session_id, created_at);

ALTER TABLE dispatch_sessions
    ADD CONSTRAINT dispatch_winner_offer_fk
    FOREIGN KEY (winner_offer_id)
    REFERENCES dispatch_offers(id);

CREATE UNIQUE INDEX dispatch_one_pending_offer_per_driver
    ON dispatch_offers (dispatch_session_id, driver_id)
    WHERE status IN ('PENDING', 'ACCEPTING', 'ACCEPTED');