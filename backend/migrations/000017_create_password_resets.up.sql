BEGIN;

CREATE TABLE password_resets (
    user_id BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    code_hmac BYTEA NOT NULL CHECK (octet_length(code_hmac) = 32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    failed_attempts INT NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
    CHECK (expires_at > created_at)
);

CREATE INDEX idx_password_resets_expires_at ON password_resets (expires_at);

COMMIT;
