package handler

import (
	"context"
	"errors"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	authdto "preditto/internal/dto/auth"
	"preditto/internal/mailer"
	"preditto/internal/response"
	"preditto/internal/service"
)

// RequestPasswordReset accepts an email for recovery.
// @Summary Request a password reset code
// @Tags Auth
// @Description Public. Uniform asynchronous acceptance for unknown, blocked and throttled emails. Six digits, valid for ten minutes. Resend after 60 seconds.
// @Accept json
// @Produce json
// @Param request body authdto.PasswordResetRequest true "Account email"
// @Success 202 {object} apidocs.EmptySuccess
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST"
// @Failure 429 {object} apidocs.Error "TOO_MANY_REQUESTS"
// @Router /api/auth/password-reset/request [post]
func (h *AuthHandler) RequestPasswordReset(c *gin.Context) {
	var req authdto.PasswordResetRequest
	if c.ShouldBindJSON(&req) != nil {
		authError(c, service.ErrInvalidRequest)
		return
	}
	select {
	case h.resetWorkers <- struct{}{}:
	default:
		c.Header("Retry-After", "60")
		response.AbortError(c, http.StatusTooManyRequests, response.TooManyRequests)
		return
	}
	// Decouple both account lookup and SMTP from response timing. Bound outstanding work.
	go func(email string) {
		defer func() { <-h.resetWorkers }()
		ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		defer cancel()
		code, err := h.service.RequestPasswordReset(ctx, email)
		if err != nil {
			log.Print("password reset request failed")
			return
		}
		if code == "" {
			return
		}
		err = mailer.Send(ctx, mailer.Message{
			To:      email,
			Subject: "Восстановление пароля Preditto",
			Text:    "Код для восстановления пароля: " + code + ". Он действует 10 минут.",
		})
		if err != nil {
			log.Print("password reset email delivery failed")
		}
	}(req.Email)
	response.Success(c, http.StatusAccepted, nil)
}

// VerifyResetCode exchanges the email code for a single-use reset credential.
// @Summary Verify a password reset code
// @Tags Auth
// @Description Public. Five attempts per code. Success consumes the code and returns an opaque token valid for ten minutes.
// @Accept json
// @Produce json
// @Param request body authdto.VerifyResetCodeRequest true "Email and six ASCII digits"
// @Success 200 {object} apidocs.Success{data=authdto.ResetTokenResponse}
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST or INVALID_RESET_CODE"
// @Failure 429 {object} apidocs.Error "TOO_MANY_REQUESTS"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Router /api/auth/password-reset/verify [post]
func (h *AuthHandler) VerifyResetCode(c *gin.Context) {
	var req authdto.VerifyResetCodeRequest
	if c.ShouldBindJSON(&req) != nil {
		authError(c, service.ErrInvalidRequest)
		return
	}
	token, err := h.service.VerifyResetCode(c.Request.Context(), req)
	if err != nil {
		resetError(c, err)
		return
	}
	response.Success(c, http.StatusOK, authdto.ResetTokenResponse{ResetToken: token})
}

// ConfirmPasswordReset consumes the reset credential and changes the password.
// @Summary Set a new password
// @Tags Auth
// @Description Public. The reset_token_hash field carries the opaque token from verify. Consumes recovery credentials and revokes all refresh sessions atomically.
// @Accept json
// @Produce json
// @Param request body authdto.ConfirmPasswordResetRequest true "Reset credential and matching passwords"
// @Success 200 {object} apidocs.EmptySuccess
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST or INVALID_RESET_TOKEN"
// @Failure 429 {object} apidocs.Error "TOO_MANY_REQUESTS"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Router /api/auth/password-reset/confirm [post]
func (h *AuthHandler) ConfirmPasswordReset(c *gin.Context) {
	var req authdto.ConfirmPasswordResetRequest
	if c.ShouldBindJSON(&req) != nil {
		authError(c, service.ErrInvalidRequest)
		return
	}
	if err := h.service.ConfirmPasswordReset(c.Request.Context(), req); err != nil {
		resetError(c, err)
		return
	}
	response.Success(c, http.StatusOK, nil)
}

// Keep database and driver diagnostics out of request logs for recovery credentials.
func resetError(c *gin.Context, err error) {
	if errors.Is(err, service.ErrInvalidResetCode) || errors.Is(err, service.ErrInvalidResetToken) || errors.Is(err, service.ErrInvalidRequest) {
		authError(c, err)
		return
	}
	log.Print("password reset transaction failed")
	response.AbortError(c, http.StatusInternalServerError, response.InternalError)
}
