# Architecture

Reviewed 2026-12-26 against this checkout. See [functional owners](modules/index.md) for individual rules, tests and limitations.

## System overview

React and TypeScript run in the browser. The [frontend](frontend.md) uses relative `/api` URLs, forwarded by [Vite in development](../frontend/README.md#assets-and-api-integration) or by the deployment's same-origin proxy. One [Go module](../backend/go.mod) serves HTTP via Gin and accesses PostgreSQL through `database/sql` and `lib/pq`. Backend packages are organized by layer.

[Compose](../docker-compose.yaml) waits for PostgreSQL health, [migrations](../backend/migrations/README.md) and [development seeds](../backend/seeds/README.md) in that order before starting the backend. The [seed CLI](../backend/cmd/seed/main.go) uses database-only configuration and one [ordered transaction](../backend/seeds/development/seed.go). Reruns can overwrite development data. The API itself runs neither step. `/health` checks process responsiveness only.

## Request flow

1. [main.go](../backend/cmd/api/main.go) loads configuration, opens PostgreSQL, configures mail and composes dependencies in `newRouter`. [router.New](../backend/internal/router/router.go) installs logging, error fallback and recovery. [Route groups](../backend/internal/router) attach middleware per endpoint.
2. For protected requests `RequireAuth` validates identity, then `LoadUser` loads the [shared profile and role snapshot](modules/users.md#current-user-snapshot). Registration adds the admin role check. Predictions add [active participation](modules/tournaments.md#participation-and-selection) in the selected tournament. A role assignment alone grants no tournament membership.
3. Handlers bind DTOs and translate errors. Services coordinate use cases. Repositories issue parameterized SQL with the caller's context. Dependencies are mostly concrete, with narrow interfaces at selected consumers. See [coding conventions](../.aiassistant/rules/project.md).
4. The [response contract](../backend/docs/responses.md) defines envelopes and exceptions. [Swagger](../backend/docs/swagger.md) uses annotations, DTOs, models and [envelope types](../backend/internal/apidocs). The Swagger UI and JSON specification require `APP_ENV=development`. [Coverage tests](../backend/cmd/api/swagger_test.go) use the same router as the API.

## Frontend application lifecycle

[App.tsx](../frontend/src/App.tsx) combines layout and access guards with shared user state. Login and admin registration call the Go API. Profile, tournament selection and the prediction editor consume the authenticated session. Follow [routing and state](frontend.md#routing-and-state) and [API and sessions](frontend.md#api-and-sessions) before changing shared behavior. Server-side checks enforce actual access.

## Persistence and external effects

- [Auth transactions](modules/auth.md#transactions-and-concurrency) use callback-scoped auth and user repositories backed by one `sql.Tx`. Profile updates use a separate [user transaction](modules/users.md#data-and-constraints). File writes for avatars cannot share SQL atomicity.
- [Batch prediction saves](modules/predictions.md#tournament-consistency) commit independently per match. An HTTP 422 response can include successful writes. Scoring in [development fixtures](../backend/seeds/README.md#league-phase-predictions) is separate from the schema-only [rankings](modules/rankings.md). Production scoring, payments and payouts have no implemented service.
- The [mail sender](modules/email.md) is process-wide. Login sends synchronously after commit. Password recovery accepts requests asynchronously and sends after code persistence.
- Check [migration baselines](../backend/migrations/README.md#current-baseline) and [active risks](system_state.md) before advising on existing databases. See the [command index](commands/index.md) for verification prerequisites.

## Shared constants

Domain values live in [models](../backend/internal/model). Account statuses use uppercase, tournament and participation statuses lowercase. Verify enforcement in SQL and application logic. [Public error codes](../backend/internal/response/error.go) are separate from service and repository errors.
