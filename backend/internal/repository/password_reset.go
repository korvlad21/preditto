package repository

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"preditto/internal/model"
)

// Every recovery transaction locks the user before reading or modifying the reset row.
// An exclusive lock also serializes password changes with login and refresh.
func (r *UserRepository) LockActiveResetUser(ctx context.Context, email string) (int64, error) {
	var id int64
	err := r.query.QueryRowContext(ctx, `SELECT id FROM users WHERE email = $1 AND status = $2 FOR UPDATE`, email, model.UserStatusActive).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	return id, err
}

func (r *UserRepository) ChangePasswordHash(ctx context.Context, id int64, hash string) error {
	_, err := r.query.ExecContext(ctx, `UPDATE users SET password_hash = $2 WHERE id = $1`, id, hash)
	return err
}

type ResetCode struct {
	MAC                  []byte
	CreatedAt, ExpiresAt time.Time
	FailedAttempts       int
	Verified             bool
}

func (r *AuthRepository) ResetCode(ctx context.Context, id int64, email string) (ResetCode, error) {
	var code ResetCode
	err := r.query.QueryRowContext(ctx, `
		SELECT code_hmac, created_at, expires_at, failed_attempts, reset_token_hash IS NOT NULL
		FROM password_resets WHERE user_id = $1 AND email = $2 FOR UPDATE`, id, email).
		Scan(&code.MAC, &code.CreatedAt, &code.ExpiresAt, &code.FailedAttempts, &code.Verified)
	if errors.Is(err, sql.ErrNoRows) {
		return code, ErrNotFound
	}
	return code, err
}

func (r *AuthRepository) ReplaceResetCode(ctx context.Context, id int64, email string, mac []byte, now, expires time.Time) error {
	_, err := r.query.ExecContext(ctx, `
		INSERT INTO password_resets (user_id, email, code_hmac, created_at, expires_at)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email, code_hmac = EXCLUDED.code_hmac,
			created_at = EXCLUDED.created_at, expires_at = EXCLUDED.expires_at, failed_attempts = 0,
			reset_token_hash = NULL, reset_token_expires_at = NULL`, id, email, mac, now, expires)
	return err
}

func (r *AuthRepository) CountFailedResetAttempt(ctx context.Context, id int64) error {
	_, err := r.query.ExecContext(ctx, `UPDATE password_resets SET failed_attempts = failed_attempts + 1 WHERE user_id = $1`, id)
	return err
}

func (r *AuthRepository) IssueResetToken(ctx context.Context, id int64, hash []byte, expires time.Time) error {
	_, err := r.query.ExecContext(ctx, `UPDATE password_resets SET reset_token_hash = $2, reset_token_expires_at = $3 WHERE user_id = $1`, id, hash, expires)
	return err
}

func (r *AuthRepository) ResetEmailByToken(ctx context.Context, hash []byte) (string, error) {
	var email string
	err := r.query.QueryRowContext(ctx, `SELECT email FROM password_resets WHERE reset_token_hash = $1`, hash).Scan(&email)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return email, err
}

// Recheck the credential after acquiring the user lock, including any intervening resend.
func (r *AuthRepository) ConsumeResetToken(ctx context.Context, id int64, hash []byte) error {
	result, err := r.query.ExecContext(ctx, `DELETE FROM password_resets WHERE user_id = $1
		AND reset_token_hash = $2 AND reset_token_expires_at > clock_timestamp()`, id, hash)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return ErrNotFound
	}
	return err
}

func (r *AuthRepository) RevokeUserSessions(ctx context.Context, id int64) error {
	_, err := r.query.ExecContext(ctx, `UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND revoked_at IS NULL`, id)
	return err
}
