# Authentication API

All responses follow the [shared API contract and client migration guide](responses.md).

See [authentication ownership](../../AI_LEARN/modules/auth.md) for implementation and [client sessions](../../AI_LEARN/frontend.md#api-and-sessions) for token handling.

## Configuration and startup

Follow [setup](../../README.md#development-with-docker-compose) for independent JWT secrets, access and refresh lifetimes and [migrations](../migrations/README.md#current-baseline). Refresh sessions require migration 9 and password recovery requires the revised migration 17. Provision the participant role and first admin through [development seeds](../seeds/README.md#accounts-and-roles) or deployment bootstrap before registering users.

## Routes and validation

| Method | Route | Success |
| --- | --- | --- |
| POST | `/api/auth/register` | 201, user and token pair |
| POST | `/api/auth/login` | 200, user and token pair |
| POST | `/api/auth/refresh` | 200, token pair |
| POST | `/api/auth/logout` | 200, `{"success":true}` |
| POST | `/api/auth/password-reset/request` | 202, accepted |
| POST | `/api/auth/password-reset/verify` | 200, single-use reset credential |
| POST | `/api/auth/password-reset/confirm` | 200, password changed |

Send `Content-Type: application/json`. Auth responses use `Cache-Control: no-store`.
Request bodies are limited to 16 KiB. DTO validation and malformed JSON return 400.

- Username: 3-50 ASCII letters, digits, underscores, dots, or hyphens. Excluding
  `@` keeps username and email login namespaces separate for new registrations.
- First and last name: required, not whitespace-only, at most 100 characters each.
- Email: required, valid format, at most 255 characters.
- Password: at least 8 characters and at most 72 UTF-8 bytes, matching bcrypt's
  input limit. Confirmation must match exactly. Passwords are never trimmed.
- Favorite team: optional or null; when supplied, a positive existing team ID.
- Username and email uniqueness follow the existing case-sensitive PostgreSQL
  constraints. Inputs are not silently lowercased or normalized.

## Password recovery

All three operations are public JSON POST requests under `/api/auth/password-reset`.

| Operation | JSON body | Result |
| --- | --- | --- |
| `request` | `{"email":"user@example.com"}` | HTTP 202 with `{"success":true}` |
| `verify` | `{"email":"user@example.com","code":"012345"}` | HTTP 200 with `{"success":true,"data":{"reset_token_hash":"<one-time token>"}}` |
| `confirm` | `{"reset_token_hash":"<one-time token>","password":"new password","password_confirmation":"new password"}` | HTTP 200 with `{"success":true}` |

The request handler accepts a syntactically valid email up to 255 characters. Account lookup and mail delivery run after acceptance in a bounded background task. Unknown, blocked and recently requested addresses receive the same public response. Delivery requires working SMTP. A failed delivery can be retried after the cooldown. A process restart can interrupt an accepted delivery.

For an active account the service sends a random six-digit code to its current, case-sensitive email. The code expires after ten minutes. Reissuing after 60 seconds replaces the previous code and any reset token. Each issuance permits five unsuccessful verification attempts. Missing, incorrect, expired, exhausted and previously exchanged codes share HTTP 400 `INVALID_RESET_CODE`. An email change invalidates outstanding recovery credentials.

The wire field `reset_token_hash` carries an opaque 64-character hexadecimal bearer credential. The database stores its SHA-256 digest. Verification exchanges the code once and starts a separate ten-minute token lifetime. Confirmation enforces registration's password rules, consumes the token, updates the bcrypt hash and revokes every refresh session in one transaction. Unknown, expired and used tokens return HTTP 400 `INVALID_RESET_TOKEN`. Access JWTs expire on their original schedule.

The routes share a per-process fixed-window budget of 30 calls per minute per TCP peer. Proxied clients share their proxy's budget. Exhausted budgets or saturated request workers return HTTP 429 `TOO_MANY_REQUESTS` with `Retry-After`. The per-account cooldown and attempt count are enforced in PostgreSQL across instances. Invalid payloads return HTTP 400 `INVALID_REQUEST`.

## Remember Me

Login accepts optional JSON `remember_me`:

| Value | Refresh lifetime |
| --- | --- |
| `true` | `JWT_REFRESH_TOKEN_TTL` (configured example: 720h / 30 days) |
| `false` | `JWT_REFRESH_TOKEN_SHORT_TTL` (default: 12h) |
| Omitted or `null` | Existing `JWT_REFRESH_TOKEN_TTL` behavior for compatibility |

For example, login accepts
`{"login":"korvlad21","password":"password","remember_me":false}`.
Strings, numbers, arrays and objects for this field return 400 `INVALID_REQUEST`.
Access lifetime, response envelopes and `expires_in` (access lifetime in seconds)
are unchanged. The client manages storage. The API sets no session cookie.

Registration always selects `remember_me = false` on the backend and issues a
short refresh token. The registration DTO has no `remember_me` field; if a client
sends it, it is ignored like other unknown fields. This intentionally changes
registration without the field from a long session to a short session.

The selected mode is embedded in the signed refresh JWT, never trusted from the
refresh request body. Rotation copies the verified mode to the new token and
uses the currently configured TTL for that mode, starting from issuance time.
There is no absolute session lifetime cap. Existing refresh JWTs without the
claim remain valid and retain legacy behavior during rotation. No schema change
is needed: the existing stored hash binds the entire signed token, including
its mode, to the session. Logout and single-use rotation retain their existing
transactional behavior. Deploying this feature does not change the expiration
of tokens already issued.

## Registration

Only an authenticated user with `model.RoleCodeAdmin` may register an account.
Send the admin's access token in the Authorization header. Missing, invalid,
expired or wrong-type tokens return `401 UNAUTHORIZED`; users without the admin
role receive `403 FORBIDDEN`. Client-supplied roles or user IDs cannot grant access.
The existing LoadUser behavior applies: a deleted caller returns `404 USER_NOT_FOUND`
and snapshot-loading failures return `500 INTERNAL_ERROR`. Authorization failures
do not create a user, profile, role assignment or refresh session.

```http
POST /api/auth/register
Authorization: Bearer <admin access JWT>
Content-Type: application/json

{
  "username": "korvlad21",
  "first_name": "Vladislav",
  "last_name": "Korobkin",
  "email": "example@example.com",
  "password": "password",
  "password_confirmation": "password",
  "favorite_team_id": 5
}
```

Example response (IDs and JWT placeholders are illustrative):

```json
{
  "success": true,
  "data": {
    "access_token": "<access JWT>",
    "refresh_token": "<refresh JWT>",
    "token_type": "Bearer",
    "expires_in": 900,
    "user": {
      "id": 81,
      "username": "korvlad21",
      "email": "example@example.com",
      "status": "ACTIVE",
      "first_name": "Vladislav",
      "last_name": "Korobkin",
      "favorite_team_id": 5
    }
  }
}
```

Registration creates an ACTIVE account, profile with null avatar, participant role assignment and first refresh session atomically. A uniqueness conflict or invalid favorite team rolls back registration. Only committed accounts receive tokens.

The returned tokens belong to the new participant. An admin client must retain its own session. Committed role changes take effect on the next request, even with the same access token.

## Login

```http
POST /api/auth/login
Content-Type: application/json

{"login":"korvlad21","password":"password"}
```

`login` may also be `example@example.com`. The 200 response has the same shape as
registration, including the user and a newly persisted token pair. Each successful
login creates an independent session.

After the session commits, the login handler attempts a synchronous email
notification to the account email when mail is enabled. SMTP failure or disabled
mail does not change the HTTP 200 response or token pair. A send may delay the
response up to the configured SMTP timeout (or request cancellation). Rejected
login and registration do not send notifications.

Wrong passwords and unknown logins both return HTTP 401 with the following body.

```json
{
  "success": false,
  "error": "INVALID_CREDENTIALS"
}
```

Only `ACTIVE` users may log in or refresh. A `BLOCKED` user with a correct password
receives 403; an incorrect password still receives the generic 401. The service
rechecks the user under a shared row lock before issuing a session, protecting
against concurrent status or password changes.

## Refresh rotation

```http
POST /api/auth/refresh
Content-Type: application/json

{"refresh_token":"<current refresh JWT>"}
```

```json
{
  "success": true,
  "data": {
    "access_token": "<new access JWT>",
    "refresh_token": "<new refresh JWT>",
    "token_type": "Bearer",
    "expires_in": 900
  }
}
```

The TokenManager requires HS256, a valid signature using the refresh secret,
expiration, issued-at time, positive user subject, nonempty JTI, and
`token_type = refresh`. JWTs contain `sub`, `iat`, `exp`, `jti`, and
`token_type`. Refresh JWTs additionally contain `remember_me`: false for registration, or the
explicitly selected login mode; access JWTs do not. Both JTIs are generated
independently with `crypto/rand`.

Rotation revokes the previous session and persists its replacement atomically. Concurrent refreshes of the same valid token serialize. Only one succeeds and later attempts receive HTTP 401. See [transaction rules](../../AI_LEARN/modules/auth.md#transactions-and-concurrency).

The client must replace its stored pair after success and serialize refresh
requests. Old tokens cannot be retried after a committed rotation, even if the
response was lost. Reuse rejects that token; this implementation does not revoke
other sessions or implement token-family compromise detection.

## Logout and protected endpoints

```http
POST /api/auth/logout
Content-Type: application/json

{"refresh_token":"<current refresh JWT>"}
```

Logout revokes the supplied refresh session and returns HTTP 200 with `{"success":true}`. Repeating logout for that unexpired revoked token succeeds. Missing or empty `refresh_token` fails request validation (400 `INVALID_REQUEST`). An invalid or expired credential returns 401 `INVALID_TOKEN`. A blocked user may still log out. Other sessions remain valid.

See [the user API contract](user.md) for the authenticated profile.

Send `Authorization: Bearer <access JWT>`. Access credentials require the access key, HS256, valid claims and `token_type = access`. Blocking prevents new login and refresh but does not immediately invalidate issued access tokens. The [user snapshot](../../AI_LEARN/modules/users.md#current-user-snapshot) provides current roles.

## Errors

All auth and middleware errors use `{"success":false,"error":"CODE"}`.
PostgreSQL details, JWT library errors, and password/token hashes are never sent
in responses. PasswordHash also has a defensive `json:"-"` model tag.

| Status | Code |
| --- | --- |
| 400 | `INVALID_REQUEST`, `FAVORITE_TEAM_NOT_FOUND`, `INVALID_RESET_CODE`, `INVALID_RESET_TOKEN` |
| 401 | `INVALID_CREDENTIALS`, `INVALID_TOKEN`, `UNAUTHORIZED` |
| 403 | `USER_BLOCKED`, `FORBIDDEN` |
| 404 | `USER_NOT_FOUND` |
| 409 | `USERNAME_ALREADY_EXISTS`, `EMAIL_ALREADY_EXISTS` |
| 429 | `TOO_MANY_REQUESTS` |
| 500 | `INTERNAL_ERROR` |

## Verification

See [auth verification](../../AI_LEARN/modules/auth.md#verification) for targeted tests and [Go prerequisites](../../AI_LEARN/commands/topics/go.md#postgresql-test-prerequisites) for disposable PostgreSQL. Include the configuration package for TTL or secret validation changes.

JWT parsing options follow the [golang-jwt documentation](https://golang-jwt.github.io/jwt/usage/parse/).
