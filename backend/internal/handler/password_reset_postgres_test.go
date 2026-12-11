package handler_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"testing"
	"time"

	authdto "preditto/internal/dto/auth"
	usersdto "preditto/internal/dto/users"
	"preditto/internal/repository"
	"preditto/internal/service"
)

func TestPasswordResetLifecycle(t *testing.T) {
	db := postgres(t)
	api, tokens := testAPI(t, db)
	account := register(t, api)
	email := account.User.Email
	svc, err := service.NewAuthService(repository.NewAuthRepository(db), repository.NewUserRepository(db), tokens)
	if err != nil {
		t.Fatal(err)
	}

	issue := func() string {
		t.Helper()
		code, err := svc.RequestPasswordReset(context.Background(), email)
		if err != nil || !regexp.MustCompile(`^[0-9]{6}$`).MatchString(code) {
			t.Fatal("code issuance failed", err)
		}
		return code
	}
	verify := func(code string) authdto.VerifyResetCodeRequest {
		return authdto.VerifyResetCodeRequest{Email: email, Code: code}
	}
	exchange := func(code string) string {
		t.Helper()
		w := call(t, api, "password-reset/verify", verify(code))
		var data authdto.ResetTokenResponse
		if w.Code != 200 || json.Unmarshal(successData(t, w, ""), &data) != nil || len(data.ResetToken) != 64 {
			t.Fatal("token issuance failed")
		}
		return data.ResetToken
	}
	confirm := func(token string) authdto.ConfirmPasswordResetRequest {
		return authdto.ConfirmPasswordResetRequest{ResetToken: token, Password: "updated password", PasswordConfirmation: "updated password"}
	}
	allowResend := func() { execSQL(t, db, `UPDATE password_resets SET created_at=created_at-interval '61 seconds'`) }

	code := issue()
	var mac []byte
	if err := db.QueryRow("SELECT code_hmac FROM password_resets").Scan(&mac); err != nil || !bytes.Equal(mac, tokens.ResetCodeMAC(account.User.ID, email, code)) {
		t.Fatal("stored code MAC mismatch")
	}
	if duplicate, err := svc.RequestPasswordReset(context.Background(), email); err != nil || duplicate != "" {
		t.Fatal("resend cooldown", err)
	}
	allowResend()
	next := issue()
	assertError(t, call(t, api, "password-reset/verify", verify(code)), 400, "INVALID_RESET_CODE")
	token := exchange(next)
	var digest []byte
	want := sha256.Sum256([]byte(token))
	if err := db.QueryRow("SELECT reset_token_hash FROM password_resets").Scan(&digest); err != nil || !bytes.Equal(digest, want[:]) {
		t.Fatal("stored token hash mismatch")
	}
	assertError(t, call(t, api, "password-reset/verify", verify(next)), 400, "INVALID_RESET_CODE")
	// Reissuing a code also invalidates a token from the previous exchange.
	allowResend()
	code = issue()
	assertError(t, call(t, api, "password-reset/confirm", confirm(token)), 400, "INVALID_RESET_TOKEN")
	token = exchange(code)
	invalid := confirm(token)
	invalid.PasswordConfirmation = "different"
	assertError(t, call(t, api, "password-reset/confirm", invalid), 400, "INVALID_REQUEST")
	invalid.Password = strings.Repeat("я", 37)
	invalid.PasswordConfirmation = invalid.Password
	assertError(t, call(t, api, "password-reset/confirm", invalid), 400, "INVALID_REQUEST")

	if w := call(t, api, "login", authdto.LoginRequest{Login: email, Password: registration().Password}); w.Code != 200 {
		t.Fatal("second session setup")
	}
	// Force the last write to fail. The previous password, sessions and token must survive.
	execSQL(t, db, `ALTER TABLE refresh_tokens ADD CONSTRAINT test_revoke_failure CHECK (revoked_at IS NULL)`)
	assertError(t, call(t, api, "password-reset/confirm", confirm(token)), 500, "INTERNAL_ERROR")
	if w := call(t, api, "login", authdto.LoginRequest{Login: email, Password: registration().Password}); w.Code != 200 {
		t.Fatal("password did not roll back")
	}
	execSQL(t, db, `ALTER TABLE refresh_tokens DROP CONSTRAINT test_revoke_failure`)

	statuses := make(chan int, 2)
	for i := 0; i < 2; i++ {
		go func() { statuses <- call(t, api, "password-reset/confirm", confirm(token)).Code }()
	}
	a, b := <-statuses, <-statuses
	if !((a == 200 && b == 400) || (a == 400 && b == 200)) {
		t.Fatalf("concurrent confirm statuses %d/%d", a, b)
	}
	assertError(t, call(t, api, "password-reset/confirm", confirm(token)), 400, "INVALID_RESET_TOKEN")
	var sessions, resets int
	if err := db.QueryRow(`SELECT (SELECT count(*) FROM refresh_tokens WHERE revoked_at IS NULL), (SELECT count(*) FROM password_resets)`).Scan(&sessions, &resets); err != nil || sessions != 0 || resets != 0 {
		t.Fatal("reset did not consume sessions and token", err)
	}
	assertError(t, call(t, api, "refresh", authdto.RefreshRequest{RefreshToken: account.RefreshToken}), 401, "INVALID_TOKEN")
	assertError(t, call(t, api, "login", authdto.LoginRequest{Login: email, Password: registration().Password}), 401, "INVALID_CREDENTIALS")
	if w := call(t, api, "login", authdto.LoginRequest{Login: email, Password: confirm(token).Password}); w.Code != 200 {
		t.Fatal("new password login failed")
	}
}

func TestResetCodeAttemptsExpirationAndReplay(t *testing.T) {
	db := postgres(t)
	api, tokens := testAPI(t, db)
	const email = "admin@example.test"
	svc, err := service.NewAuthService(repository.NewAuthRepository(db), repository.NewUserRepository(db), tokens)
	if err != nil {
		t.Fatal(err)
	}
	issue := func() string {
		t.Helper()
		execSQL(t, db, `UPDATE password_resets SET created_at=created_at-interval '2 minutes'`)
		code, err := svc.RequestPasswordReset(context.Background(), email)
		if err != nil || code == "" {
			t.Fatal("issue failed", err)
		}
		return code
	}
	code := issue()
	req := authdto.VerifyResetCodeRequest{Email: email, Code: "000000"}
	if req.Code == code {
		req.Code = "999999"
	}
	for i := 0; i < 5; i++ {
		assertError(t, call(t, api, "password-reset/verify", req), 400, "INVALID_RESET_CODE")
	}
	req.Code = code
	assertError(t, call(t, api, "password-reset/verify", req), 400, "INVALID_RESET_CODE")
	var attempts int
	if err := db.QueryRow("SELECT failed_attempts FROM password_resets").Scan(&attempts); err != nil || attempts != 5 {
		t.Fatal("attempt counter", attempts, err)
	}
	req.Code = issue()
	execSQL(t, db, `UPDATE password_resets SET created_at=now()-interval '11 minutes', expires_at=now()-interval '1 minute'`)
	assertError(t, call(t, api, "password-reset/verify", req), 400, "INVALID_RESET_CODE")
	req.Code = issue()
	results := make(chan string, 2)
	for i := 0; i < 2; i++ {
		go func() {
			token, err := svc.VerifyResetCode(context.Background(), req)
			if err != nil && !errors.Is(err, service.ErrInvalidResetCode) {
				t.Error(err)
			}
			results <- token
		}()
	}
	a, b := <-results, <-results
	if (a == "") == (b == "") {
		t.Fatal("concurrent verify must issue exactly one token")
	}
	execSQL(t, db, `UPDATE password_resets SET created_at=now()-interval '11 minutes', reset_token_expires_at=now()-interval '1 minute'`)
	assertError(t, call(t, api, "password-reset/confirm", authdto.ConfirmPasswordResetRequest{ResetToken: a + b, Password: "new password", PasswordConfirmation: "new password"}), 400, "INVALID_RESET_TOKEN")
}

func TestResetRequestPublicResponse(t *testing.T) {
	db := postgres(t)
	api, _ := testAPI(t, db)
	for _, email := range []string{"absent@example.test", "admin@example.test", "admin@example.test"} {
		w := call(t, api, "password-reset/request", authdto.PasswordResetRequest{Email: email})
		if w.Code != 202 || w.Body.String() != `{"success":true}` {
			t.Fatal("request should return generic acceptance", w.Code)
		}
	}
	deadline := time.Now().Add(3 * time.Second)
	for {
		var count int
		if err := db.QueryRow("SELECT count(*) FROM password_resets WHERE email='admin@example.test'").Scan(&count); err != nil {
			t.Fatal(err)
		}
		if count == 1 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("accepted request did not issue a code")
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestPasswordResetRateLimit(t *testing.T) {
	api, _ := testAPI(t, nil)
	for i := 0; i < 30; i++ {
		assertError(t, call(t, api, "password-reset/request", map[string]string{"email": "bad"}), 400, "INVALID_REQUEST")
	}
	w := call(t, api, "password-reset/verify", map[string]string{})
	assertError(t, w, 429, "TOO_MANY_REQUESTS")
	if w.Header().Get("Retry-After") == "" {
		t.Error("missing Retry-After")
	}
}

func TestResetEmailChangeAndConcurrentResend(t *testing.T) {
	db := postgres(t)
	api, tokens := testAPI(t, db)
	user := register(t, api).User
	users := repository.NewUserRepository(db)
	svc, err := service.NewAuthService(repository.NewAuthRepository(db), users, tokens)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	issued := make(chan string, 4)
	for i := 0; i < cap(issued); i++ {
		go func() {
			code, err := svc.RequestPasswordReset(ctx, user.Email)
			if err != nil {
				t.Error(err)
			}
			issued <- code
		}()
	}
	var code string
	for i := 0; i < cap(issued); i++ {
		if result := <-issued; result != "" {
			if code != "" {
				t.Fatal("concurrent requests issued multiple codes")
			}
			code = result
		}
	}
	token, err := svc.VerifyResetCode(ctx, authdto.VerifyResetCodeRequest{Email: user.Email, Code: code})
	if err != nil {
		t.Fatal(err)
	}
	for _, email := range []string{"changed@example.test", user.Email} {
		if _, err := users.UpdateUser(ctx, usersdto.UpdateUserRequest{UserID: user.ID, Email: email}, nil); err != nil {
			t.Fatal(err)
		}
	}
	assertError(t, call(t, api, "password-reset/confirm", authdto.ConfirmPasswordResetRequest{
		ResetToken: token, Password: "new password", PasswordConfirmation: "new password",
	}), 400, "INVALID_RESET_TOKEN")
	execSQL(t, db, "UPDATE users SET status='BLOCKED' WHERE id=$1", user.ID)
	for _, email := range []string{user.Email, "unknown@example.test"} {
		if code, err := svc.RequestPasswordReset(ctx, email); err != nil || code != "" {
			t.Fatal("ineligible address issued a code", err)
		}
	}
}
