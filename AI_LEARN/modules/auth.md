# Auth

Reviewed: 2026-11-08; admin-only registration, authorization denials and transactional rollback verified against disposable PostgreSQL with race detection; middleware/router tests, Swagger checks and affected-package vet passed.

## Purpose and API

Owns registration, credential verification, JWT issuance, refresh-session rotation and logout. Read this for password rules, tokens, sessions or authentication failures. Account/profile storage belongs to [users](users.md).

| POST route | Successful result |
| --- | --- |
| `/api/auth/register` | 201, user and token pair |
| `/api/auth/login` | 200, user and token pair |
| `/api/auth/refresh` | 200, replacement token pair |
| `/api/auth/logout` | 200, success without data |
| `/api/auth/password-reset/request` | 202, submission accepted |
| `/api/auth/password-reset/verify` | 200, one-time reset token |
| `/api/auth/password-reset/confirm` | 200, password changed |

Exact fields, validation bounds, errors and examples live in the [auth contract](../../backend/docs/auth.md), which uses the [shared response contract](../../backend/docs/responses.md). Registration requires an authenticated admin; login, refresh and logout are public, with refresh/logout validating the submitted refresh credential. Auth requests are limited to 16 KiB and responses have no-store/no-cache headers.

Auth handler Swagger annotations reuse the auth request/response DTOs and User model. See the [Swagger guide](../../backend/docs/swagger.md) for generation and shared envelope ownership.

## Business behavior

- Signed-in users can start password recovery from their profile. The frontend requests a code for the current account email on click and opens the code step under the authenticated layout. Both entry points use the same [reset form](../../frontend/src/components/PasswordResetForm/PasswordResetForm.tsx) and public recovery endpoints. After profile recovery the frontend signs in with the new password and the existing Remember Me preference, then shows confirmation on the profile. Guest recovery and unsuccessful automatic sign-in lead to login.
- Registration runs RequireAuth, LoadUser and RequireRole(model.RoleCodeAdmin) before binding the request. Missing/invalid/expired access tokens return 401 UNAUTHORIZED; an authenticated user without admin receives 403 FORBIDDEN. Roles come from the shared database-loaded UserInfo snapshot, with no extra query in RequireRole. Missing callers retain LoadUser's 404 USER_NOT_FOUND behavior; database errors fail closed with 500 INTERNAL_ERROR. Login, refresh and logout do not inherit this chain.
- Registration validates the DTO, hashes the password with bcrypt, creates an ACTIVE account and profile, assigns the existing participant role by code, and persists the first refresh session. Database uniqueness and favorite-team constraints remain authoritative; IDs are obtained from the database.
- Registration returns the new participant's user and tokens; clients must keep the registering admin's session. The transactional registration use case and response payload are unchanged.
- Login accepts username or email with case-sensitive lookup. Unknown users still trigger a bcrypt comparison; wrong-password and unknown-user responses are identical. Only ACTIVE accounts may log in or refresh.
- After successful login commits its session, the handler synchronously sends a login notification to the authenticated account email through the process-wide [mailer.Send](email.md), configured at API startup. Disabled mail is skipped without logging; delivery failures are logged without changing the successful token response. Registration and rejected login do not send email.
- Access and refresh JWTs use HS256 with different configured secrets, independent random JTIs, and distinct token types. Parsing requires the expected type/signature, expiration, issued-at time, positive user subject and nonempty JTI.
- Registration always issues a short refresh session with signed `remember_me = false`; its DTO has no mode field and client-supplied `remember_me` is ignored. Login accepts optional `remember_me`: true uses configured long refresh TTL (720h in the example), false uses short TTL (12h default), and omission/null preserves legacy behavior. A signed refresh claim carries the mode through rotation; refresh body fields cannot override it. Access TTL and response fields are unchanged. Existing JWTs without the claim remain supported; no schema migration is needed.
- Refresh is single-use rotation: revoke the old session and store a replacement atomically. The client must serialize refresh requests and replace its pair after success; a committed rotation cannot be retried with the old credential.
- Logout revokes only the submitted session. Repeating logout for a still-unexpired revoked session succeeds. A blocked account may log out. Access tokens remain valid until expiry; logout or blocking does not immediately revoke them.

## Transactions and concurrency

[AuthService](../../backend/internal/service/auth.go) receives both AuthRepository and UserRepository. `AuthRepository.InTransaction` passes callback-scoped instances backed by the same `sql.Tx`. All transactional user/session operations must use these instances, not the service's pool-backed UserRepository.

Registration commits account, profile, role assignment and refresh session together, and returns tokens only after commit. Login rechecks password hash and account status under `LockUser` before issuing a session. Refresh locks the user first (`FOR SHARE`), then the session (`FOR UPDATE`), matching parent-first deletion order. Session expiration and hash are checked after locks have been acquired. Concurrent rotations serialize and only one succeeds. A failure creating the replacement rolls back revocation. Logout locks the session before revoking it.

## Sources, models and tables

| Source | Responsibility |
| --- | --- |
| [router/auth.go](../../backend/internal/router/auth.go), [handler/auth.go](../../backend/internal/handler/auth.go) | Route declarations, request binding and HTTP error mapping |
| [service/auth.go](../../backend/internal/service/auth.go) | Use cases and transaction orchestration |
| [repository/auth.go](../../backend/internal/repository/auth.go) | Refresh-session SQL and shared transaction wrapper |
| [repository/user.go](../../backend/internal/repository/user.go), [user_roles.go](../../backend/internal/repository/user_roles.go) | User creation, lookup, locking and role assignment |
| [auth/token.go](../../backend/internal/auth/token.go) | Signing, parsing and refresh hashing |
| [request DTOs](../../backend/internal/dto/auth/request.go), [response DTOs](../../backend/internal/dto/auth/response.go) | Register/Login/RefreshRequest and TokenResponse/AuthResponse |
| [User](../../backend/internal/model/user.go), [RefreshToken](../../backend/internal/model/refresh_token.go) | Auth response account and persisted session data; hashes are excluded from JSON |

[Migration 9](../../backend/migrations/000009_create_refresh_tokens.up.sql) defines `refresh_tokens`: JTI primary key, required user FK with ON DELETE CASCADE, 32-byte token hash, expiration/creation/revocation timestamps, and user/expiration indexes. Only the SHA-256 hash of the high-entropy refresh JWT is persisted. Passwords use bcrypt, not this token hash. Accounts, profiles and role relationships are documented in [users](users.md#models-and-persistence).

[Migration 17](../../backend/migrations/000017_create_password_resets.up.sql) adds `password_resets`. The user ID is both the primary key and a foreign key with `ON DELETE CASCADE`, allowing one record per account. Each record stores the destination email, a 32-byte code HMAC, creation and expiration timestamps, and a nonnegative failed-attempt count that starts at zero. Expiration must follow creation.

The same migration adds storage for the reset token issued after code verification. The 32-byte token hash and token expiration are both nullable and must be set together. The hash is unique when present, and the token must expire after the row's creation. The cleanup index uses `COALESCE(reset_token_expires_at, expires_at)` so that the token's deadline applies once it has been issued. The [recovery service](../../backend/internal/service/password_reset.go) locks the active account before updating credentials. The mail code uses HMAC-SHA-256 with a domain-specific key derived from the refresh secret. Expiration is enforced during verification and confirmation. Expired records can remain in storage until replaced by a new request or removed with the account. Confirmation consumes the token, replaces the bcrypt hash and revokes refresh sessions transactionally. The [public API contract](../../backend/docs/auth.md#password-recovery) describes payloads, lifetimes, limits and retry behavior.

## Dependencies and limits

[Config](../../backend/internal/config/config.go) requires distinct secrets of at least 32 bytes and valid access/short-refresh/long-refresh TTLs; the [database-only seed CLI](../../backend/cmd/seed/main.go) does not require JWT settings. Registration needs a provisioned participant role and an existing admin account (development seeds or deployment bootstrap). RequireRole provides registration's role gate; there is no permission-based authorization layer, access blacklist, token-family compromise detection or refresh cleanup scheduler. Existing access-token authentication does not enforce account status on every request. See users for the shared database snapshot and role middleware.

## Verification

[Password recovery integration tests](../../backend/internal/handler/password_reset_postgres_test.go) cover cooldowns, blocked and unknown accounts, failed attempts, expiration, concurrent issuance and consumption, invalidation after email changes, rollback on session revocation failure, and login with the new password.

From `backend/`, run `go test -race -mod=readonly -count=1 ./internal/auth ./internal/dto/auth ./internal/middleware ./internal/router ./internal/handler` for changes spanning auth behavior. Narrow the package/filter when the affected scope permits; use the [Go guide](../commands/topics/go.md) for prerequisites.

[HTTP integration tests](../../backend/internal/handler/auth_postgres_test.go) require a disposable `PREDITTO_AUTH_TEST_DSN`. They cover registration authorization and absence of writes on denial, current roles with the same token, validation, uniqueness, nonsequential IDs, registration rollback at profile/role/session stages, login secrecy and blocking, refresh rejection/rollback, concurrent rotation, logout and migration 9 rollback. Remember Me tests cover configured expiration boundaries, signed-mode tampering, invalid JSON types, forced-short registration (including ignored client overrides) and login mode selection, repeated rotation, ignored refresh-body overrides and persisted expiration. Rollback and concurrent rotation tests exercise legacy, short and remembered modes. Token and middleware tests cover algorithm, signature, type, claim, header validation and exact role matching. Passing a run without the DSN does not verify database behavior.
