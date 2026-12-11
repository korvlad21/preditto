BEGIN;

CREATE TABLE password_resets (
    user_id BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    code_hmac BYTEA NOT NULL CHECK (octet_length(code_hmac) = 32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    failed_attempts INT NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
    reset_token_hash BYTEA,
    reset_token_expires_at TIMESTAMPTZ,
    CHECK (expires_at > created_at),
    CONSTRAINT chk_password_resets_token CHECK (
        (reset_token_hash IS NULL AND reset_token_expires_at IS NULL)
        OR (
            reset_token_hash IS NOT NULL
            AND octet_length(reset_token_hash) = 32
            AND reset_token_expires_at IS NOT NULL
            AND reset_token_expires_at > created_at
        )
    )
);

CREATE UNIQUE INDEX idx_password_resets_token_hash
    ON password_resets (reset_token_hash) WHERE reset_token_hash IS NOT NULL;
CREATE INDEX idx_password_resets_effective_expires_at
    ON password_resets (COALESCE(reset_token_expires_at, expires_at));

COMMIT;
