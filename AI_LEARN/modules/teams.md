# Teams and countries

Reviewed 2026-12-26 against source, seeds and contracts.

## Purpose and ownership

Owns team and country reads, seed identities and logo paths. Countries have separate code but share the team router and directory use cases. See the [API contract](../../backend/docs/teams.md) for parameters, errors and response shapes.

## Business rules

- Public lists order by name with no secondary key and return empty arrays for no matches. Team filtering reads only the JSON body. Omitted or empty country and uppercase `ALL` disable filtering. Other codes match exactly. Countries include creation time. Teams omit it and preserve nullable abbreviations and logos.
- The public single-team lookup requires a positive int64 ID. The protected [favorite lookup](../../backend/docs/teams.md#favorite-team) takes its ID from the shared user snapshot, ignoring caller selectors. A missing favorite or profile yields `data.team = null`. An unresolved ID yields `TEAM_NOT_FOUND`. Both lookups share the primary-key query and response helper.

### Frontend

The [directory client](../../frontend/src/api/teams.ts) shares one request per list per page load and retries after failure. [TeamPickerModal](../../frontend/src/components/TeamPickerModal/TeamPickerModal.tsx) provides search, country filtering and focus handling. [Country priorities](../../frontend/src/data/countries.ts) affect ordering. [TeamLogo](../../frontend/src/components/TeamLogo/TeamLogo.tsx) falls back to initials. The [profile client](../../frontend/src/api/user.ts) resolves favorites from the directory, distinguishing an absent team (`null`) from a failed lookup (`undefined`).

## Source map

| Sources | Responsibility |
| --- | --- |
| [router/team.go](../../backend/internal/router/team.go) | Three public routes and separate protected favorite-team registration |
| [team handler](../../backend/internal/handler/team.go), [country handler](../../backend/internal/handler/country.go) | Binding and response/error mapping |
| [team service](../../backend/internal/service/team.go), [country service](../../backend/internal/service/country.go) | Filter normalization and forwarding |
| [team repository](../../backend/internal/repository/team.go), [country repository](../../backend/internal/repository/country.go) | Parameterized reads and name ordering |
| [Team](../../backend/internal/model/team.go), [Country](../../backend/internal/model/country.go), [team request DTO](../../backend/internal/dto/teams/request.go) | Response projections, optional country filter and required team ID |

## Data and constraints

[Countries](../../backend/migrations/000002_create_countries.up.sql) require a unique short name. [Teams](../../backend/migrations/000003_create_teams.up.sql) require a unique slug and a country FK to `countries.short_name`. Uppercase three-letter abbreviations are seed validation. SQL permits null abbreviations and logos.

## Dependencies and limitations

[Countries](../../backend/seeds/development/countries.go) upsert by short name before [teams](../../backend/seeds/development/teams.go) upsert by slug. Reruns restore seeded fields and logo URLs while preserving IDs and unrelated rows. See the [asset inventory](../../docs/assets/team-logos.md) and [seed guide](../../backend/seeds/README.md#reference-data). [User](users.md) favorites use ON DELETE SET NULL and development profiles require specific IDs. The directory has no management API.

## Verification

From `backend/` use `go test -race -mod=readonly -count=1 ./internal/handler -run 'TestGetTeam|TestGetFavoriteTeam|TestGetAllTeams|TestGetAllCountries'` with [Go prerequisites](../commands/topics/go.md#postgresql-test-prerequisites). Check [selection and filtering](../../backend/internal/handler/team_test.go), [countries](../../backend/internal/handler/country_test.go) and [favorite snapshot reuse](../../backend/internal/handler/favorite_team_test.go). For logo changes verify the [asset checks](../../docs/assets/team-logos.md#verification).
