package auth

import (
	"errors"

	"github.com/gin-gonic/gin/binding"
)

type PasswordResetRequest struct {
	Email string `json:"email" binding:"required,email,max=255" format:"email" maxLength:"255"`
}

type VerifyResetCodeRequest struct {
	Email string `json:"email" binding:"required,email,max=255" format:"email" maxLength:"255"`
	Code  string `json:"code" binding:"required,len=6,number" minLength:"6" maxLength:"6" example:"012345"`
}

type ResetTokenResponse struct {
	// Opaque, single-use credential. Only its SHA-256 digest is stored server-side.
	ResetToken string `json:"reset_token_hash"`
}

type ConfirmPasswordResetRequest struct {
	ResetToken string `json:"reset_token_hash" binding:"required,len=64,hexadecimal" minLength:"64" maxLength:"64"`
	// At least 8 characters and at most 72 UTF-8 bytes.
	Password             string `json:"password" binding:"required,min=8" minLength:"8" format:"password"`
	PasswordConfirmation string `json:"password_confirmation" binding:"required,eqfield=Password" format:"password"`
}

func (r ConfirmPasswordResetRequest) Validate() error {
	if err := binding.Validator.ValidateStruct(r); err != nil {
		return err
	}
	if len(r.Password) > maxPasswordBytes {
		return errors.New("password exceeds bcrypt byte limit")
	}
	return nil
}
