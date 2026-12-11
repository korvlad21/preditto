package service

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"time"

	authdto "preditto/internal/dto/auth"
	"preditto/internal/repository"

	"golang.org/x/crypto/bcrypt"
)

var ErrInvalidResetCode = errors.New("invalid or expired reset code")
var ErrInvalidResetToken = errors.New("invalid or expired reset token")

// An empty code suppresses delivery for unknown, blocked and throttled accounts.
func (s *AuthService) RequestPasswordReset(ctx context.Context, email string) (string, error) {
	var code string
	err := s.repo.InTransaction(ctx, func(tx *repository.AuthRepository, users *repository.UserRepository) error {
		id, err := users.LockActiveResetUser(ctx, email)
		if errors.Is(err, repository.ErrNotFound) {
			return nil
		}
		if err != nil {
			return err
		}
		previous, err := tx.ResetCode(ctx, id, email)
		if err != nil && !errors.Is(err, repository.ErrNotFound) {
			return err
		}
		now := time.Now()
		if now.Before(previous.CreatedAt.Add(time.Minute)) {
			return nil
		}
		for {
			number, err := rand.Int(rand.Reader, big.NewInt(1000000))
			if err != nil {
				return err
			}
			code = fmt.Sprintf("%06d", number)
			mac := s.tokens.ResetCodeMAC(id, email, code)
			if !hmac.Equal(previous.MAC, mac) {
				return tx.ReplaceResetCode(ctx, id, email, mac, now, now.Add(10*time.Minute))
			}
		}
	})
	if err != nil {
		return "", err
	}
	return code, nil
}

func (s *AuthService) VerifyResetCode(ctx context.Context, req authdto.VerifyResetCodeRequest) (string, error) {
	var token string
	err := s.repo.InTransaction(ctx, func(tx *repository.AuthRepository, users *repository.UserRepository) error {
		id, err := users.LockActiveResetUser(ctx, req.Email)
		if err != nil {
			return err
		}
		code, err := tx.ResetCode(ctx, id, req.Email)
		if err != nil {
			return err
		}
		now := time.Now()
		if code.Verified || code.FailedAttempts >= 5 || !now.Before(code.ExpiresAt) {
			return ErrInvalidResetCode
		}
		if !hmac.Equal(code.MAC, s.tokens.ResetCodeMAC(id, req.Email, req.Code)) {
			// Commit the increment before returning the public validation error.
			return tx.CountFailedResetAttempt(ctx, id)
		}
		var secret [32]byte
		if _, err := rand.Read(secret[:]); err != nil {
			return err
		}
		token = hex.EncodeToString(secret[:])
		hash := sha256.Sum256([]byte(token))
		return tx.IssueResetToken(ctx, id, hash[:], now.Add(10*time.Minute))
	})
	if errors.Is(err, repository.ErrNotFound) || (err == nil && token == "") {
		return "", ErrInvalidResetCode
	}
	if err != nil {
		return "", err
	}
	return token, nil
}

func (s *AuthService) ConfirmPasswordReset(ctx context.Context, req authdto.ConfirmPasswordResetRequest) error {
	if err := req.Validate(); err != nil {
		return ErrInvalidRequest
	}
	hash := sha256.Sum256([]byte(req.ResetToken))
	err := s.repo.InTransaction(ctx, func(tx *repository.AuthRepository, users *repository.UserRepository) error {
		email, err := tx.ResetEmailByToken(ctx, hash[:])
		if err != nil {
			return err
		}
		id, err := users.LockActiveResetUser(ctx, email)
		if err != nil {
			return err
		}
		if err := tx.ConsumeResetToken(ctx, id, hash[:]); err != nil {
			return err
		}
		passwordHash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		if err := users.ChangePasswordHash(ctx, id, string(passwordHash)); err != nil {
			return err
		}
		return tx.RevokeUserSessions(ctx, id)
	})
	if errors.Is(err, repository.ErrNotFound) {
		return ErrInvalidResetToken
	}
	return err
}
