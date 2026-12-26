# Auth

Reviewed 2026-12-26 against source, schemas and test definitions.

## Purpose and ownership

Owns login, admin registration, JWTs, refresh sessions, logout and recovery. [Users](users.md) owns profiles and roles. See the [auth contract](../../backend/docs/auth.md#routes-and-validation) for endpoints, validation and errors.

## Business rules

- Registration checks `RequireAuth → LoadUser → RequireRole(admin)` before binding. Create an ACTIVE account, profile, participant role assignment and short session together. The returned tokens belong to the new account. The registering admin keeps their original session.
- Login uses a case-sensitive username or email. Unknown users also trigger bcrypt comparison and receive the same failure as wrong passwords. Only ACTIVE accounts can log in or refresh. [Login mail](email.md) runs after commit. Failure leaves tokens valid.
- Access and refresh JWTs have separate secrets, types and random JTIs. Parsing checks HS256, expiration, issued-at, positive user subject and JTI. The signed [Remember Me mode](../../backend/docs/auth.md#remember-me) survives rotation. Legacy tokens without the claim remain supported.
- Refresh is single-use. The [client](../frontend.md#api-and-sessions) serializes rotation and replaces the pair. Logout revokes only the submitted session, even for a blocked account. Repeating logout with an unexpired revoked token succeeds. Access tokens remain valid until expiry.
- [Recovery](../../backend/docs/auth.md#password-recovery) accepts valid requests uniformly for unknown, blocked and recently requested addresses. A bounded worker requests a code and sends it after commit. Reissuing invalidates the old code and token. Failed attempts commit before reporting validation errors. Verification issues a single-use bearer credential. Confirmation consumes it, replaces the password and revokes refresh sessions atomically. Email changes invalidate pending recovery.

### Frontend

[Login](../../frontend/src/pages/LoginPage/LoginPage.tsx) stores the pair, reloads the user and returns to the requested path or home. [Registration](../../frontend/src/pages/RegisterPage/RegisterPage.tsx) shows field conflicts, clears invalid favorites and resets the form on success. Avatar preview is local only. Both use the [auth client](../../frontend/src/api/auth.ts) and [validation helpers](../../frontend/src/auth/validation.ts).

[Guest recovery](../../frontend/src/pages/ForgotPasswordPage/ForgotPasswordPage.tsx) at `/forgot-password` and [profile recovery](../../frontend/src/pages/ChangePasswordPage/ChangePasswordPage.tsx) at `/profile/change-password` share the [reset form](../../frontend/src/components/PasswordResetForm/PasswordResetForm.tsx) and public API. Profile recovery starts with the signed-in email, then signs in with the new password and prior Remember Me choice. Guest recovery or failed automatic login redirects to login.

### Transactions and concurrency

[AuthService](../../backend/internal/service/auth.go) receives both AuthRepository and UserRepository. `AuthRepository.InTransaction` passes callback-scoped instances backed by the same `sql.Tx`. All transactional user/session operations must use these instances, not the service's pool-backed UserRepository.

Registration commits account, profile, role assignment and refresh session together, and returns tokens only after commit. Login rechecks password hash and account status under `LockUser` before issuing a session. Refresh locks the user first (`FOR SHARE`), then the session (`FOR UPDATE`), matching parent-first deletion order. Session expiration and hash are checked after locks have been acquired. Concurrent rotations serialize and only one succeeds. A failure creating the replacement rolls back revocation. Logout locks the session before revoking it.

## Source map

| Source | Responsibility |
| --- | --- |
| [router/auth.go](../../backend/internal/router/auth.go), [handler/auth.go](../../backend/internal/handler/auth.go) | Route declarations, request binding and HTTP error mapping |
| [service/auth.go](../../backend/internal/service/auth.go) | Use cases and transaction orchestration |
| [repository/auth.go](../../backend/internal/repository/auth.go) | Refresh-session SQL and shared transaction wrapper |
| [repository/user.go](../../backend/internal/repository/user.go), [user_roles.go](../../backend/internal/repository/user_roles.go) | User creation, lookup, locking and role assignment |
| [auth/token.go](../../backend/internal/auth/token.go) | Signing, parsing and refresh hashing |
| [request DTOs](../../backend/internal/dto/auth/request.go), [response DTOs](../../backend/internal/dto/auth/response.go) | Register/Login/RefreshRequest and TokenResponse/AuthResponse |
| [User](../../backend/internal/model/user.go), [RefreshToken](../../backend/internal/model/refresh_token.go) | Auth response account and persisted session data; hashes are excluded from JSON |
| [Recovery handler](../../backend/internal/handler/password_reset.go), [DTOs](../../backend/internal/dto/auth/password_reset.go), [rate limiter](../../backend/internal/middleware/reset_limit.go) | Public operations, delivery workers and per-process limits |
| [Recovery service](../../backend/internal/service/password_reset.go), [repository](../../backend/internal/repository/password_reset.go) | Account locking, cooldowns, attempts, exchange and revocation |

## Data and constraints

[Refresh sessions](../../backend/migrations/000009_create_refresh_tokens.up.sql) use the JTI as primary key, a 32-byte SHA-256 hash of the refresh JWT, user and expiry indexes and cascading deletion. [Accounts](users.md#data-and-constraints) use bcrypt for passwords.

[Password resets](../../backend/migrations/000017_create_password_resets.up.sql) allow one row per account, cascading on deletion. The row binds email, 32-byte code HMAC, nonnegative attempts and timestamps. A domain-specific key derives from the refresh secret. Token digest and expiry are set together. The digest is unique when present. The cleanup index uses token expiry when available. Expired rows can remain until replacement or deletion.

## Dependencies and limitations

[Configuration](../../backend/internal/config/config.go) requires distinct JWT secrets and valid TTLs. Provision the participant role and an initial admin. There is no access blacklist, token-family revocation or refresh cleanup scheduler. See [snapshot limits](users.md#current-user-snapshot).

## Verification

- [HTTP tests](../../backend/internal/handler/auth_postgres_test.go) cover admin denial without writes, registration rollback, login, concurrent rotation, Remember Me, legacy claims, logout and migration rollback.
- [Recovery tests](../../backend/internal/handler/password_reset_postgres_test.go) cover rate limits, cooldowns, attempts, expiry, replay, concurrency, email changes and rollback.
- From `backend/` run `go test -race -mod=readonly -count=1 ./internal/auth ./internal/dto/auth ./internal/middleware ./internal/router ./internal/handler` for cross-cutting auth changes. See [database prerequisites](../commands/topics/go.md#postgresql-test-prerequisites).
