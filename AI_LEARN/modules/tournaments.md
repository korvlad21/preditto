# Tournaments

Reviewed 2026-12-26 against source, migrations and seed definitions.

## Purpose and ownership

Owns tournament listing and selection, participation checks, prizes and stage persistence. [Users](users.md) stores the selection. [Predictions](predictions.md) reads stages for the selected tournament. See the [HTTP contract](../../backend/docs/tournaments.md).

## Business rules

Both operations use the authenticated [user snapshot](users.md#current-user-snapshot). Listing never re-reads the user. Status and participation filters combine with AND. The service maps empty status and lowercase `all` to no filter. Other statuses match exactly. Only JSON body filters apply. Missing profile or selection leaves all selection flags false.

One parameterized list query orders by `created_at DESC, id DESC`. It groups active participant rows by tournament, counts distinct users and computes `BOOL_OR(user_id = $2)`. `COALESCE` supplies zero and false for empty groups. Filtering by this flag preserves full participant counts. Prize joins use unique tournament/place pairs. Missing prizes remain null. Account status is independent of participation.

### Participation and selection

Selection requires a positive tournament ID and active participation. A missing active row triggers an existence check to distinguish a missing tournament (404) from denied membership (403). Only an existing profile is updated. A foreign-key conflict handles deletion during the write. Update the shared snapshot only on success. Selection neither changes membership nor requires a particular tournament status. The HTTP API does not expose clearing.

Prediction routes add [LoadParticipant](../../backend/internal/middleware/tournament_participant.go) after `RequireAuth` and `LoadUser`. The [service](../../backend/internal/service/tournament_participant.go) and [repository](../../backend/internal/repository/tournament_participant.go) resolve user and selected tournament once. `CurrentParticipant` contains ID and joined time. Missing selection or active membership here returns 404, unlike the selection operation.

### Frontend selection

[The page](../../frontend/src/pages/TournamentsPage/TournamentsPage.tsx) at `/tournaments` sends URL status and mine/not-mine filters to the API and filters current selection locally. The [mapper](../../frontend/src/api/tournaments.ts) maps planned to upcoming and cancelled to finished, derives unknown status from dates and omits missing prizes. Participant limits and prize pool are unavailable.

Active participants may select another tournament. The card changes optimistically and all selection buttons are disabled during submission. On failure the list rolls back, with 401 triggering reload. On success the [provider](../frontend.md#routing-and-state) updates selection for [prediction navigation](predictions.md#frontend-stage-selection), the page refreshes the list, focuses the new badge and shows confirmation.

## Source map

| Sources | Responsibility |
| --- | --- |
| [router](../../backend/internal/router/tournament.go), [handler](../../backend/internal/handler/tournament.go), [request DTOs](../../backend/internal/dto/tournaments/request.go) | Protected endpoints, input binding, HTTP mapping and snapshot update |
| [service](../../backend/internal/service/tournament.go), [repository](../../backend/internal/repository/tournament.go) | Selection orchestration, existence checks, listing and aggregates |
| [UserRepository](../../backend/internal/repository/user.go), [user middleware](../../backend/internal/middleware/user.go) | Profile selection persistence and shared request snapshot |
| [Tournament model](../../backend/internal/model/tournament.go), [participant model](../../backend/internal/model/tournament_participant.go) | Tournament projection, currencies, types and statuses, participation statuses and ParticipantInfo |

## Data and constraints

| Table | Important constraints |
| --- | --- |
| [tournaments, migration 10](../../backend/migrations/000010_create_tournaments.up.sql) | Unique slug; nullable status, dates, cost and currency; allowed non-null statuses are planned/active/finished/cancelled |
| [tournament_participants, migration 11](../../backend/migrations/000011_create_tournament_participants.up.sql) | Unique tournament/user pair; required active/not_paid/blocked status; indexes by user and tournament/status |
| [tournament_prize_rules, migration 12](../../backend/migrations/000012_create_tournament_prize_rules.up.sql) | Primary key tournament/place; each percentage between 0 and 100 |
| [tournament_stages, migration 13](../../backend/migrations/000013_create_tournament_stages.up.sql) | Required tournament FK without cascading deletion; unique tournament/code; positive sequence_no; nonnegative outcome/exact-score points; nullable prediction opening timestamp; index by tournament/sequence |
| [user_info, migration 4](../../backend/migrations/000004_create_user_info.up.sql) | Nullable selected_tournament_id; migration 10 adds its FK with ON DELETE SET NULL |

Participant and prize rows restrict deletion. No checks require positive prize place, a specific percentage total, ordered dates or nonnegative cost. Costs and percentages use SQL DECIMAL, seed decimal strings and nullable float64 API projections. Dates do not change tournament status.

Stage status and kind use checked VARCHAR fields. Sequence numbers may repeat. Timestamps use TIMESTAMP(6) without an update trigger. [Stage projections](../../backend/internal/model/tournament_stage.go) pair total matches with either the participant's prediction count or the finished match count. See [migration guidance](../../backend/migrations/README.md#current-baseline) for existing databases.

## Dependencies and limitations

- [Tournaments](../../backend/seeds/development/tournaments.go), [participants](../../backend/seeds/development/tournament_participants.go) and [prizes](../../backend/seeds/development/tournament_prize_rules.go) share a transaction. Resolve slugs and usernames independently of slice order. Reruns preserve identities and joined times while restoring configured status. See [datasets](../../backend/seeds/README.md#tournaments-and-participation).
- [Stages](../../backend/seeds/development/tournament_stages.go) upsert by tournament and code. UTC opening times and estimated finishes derive from the [stage calendar](../../backend/seeds/README.md#tournament-stages). Status is recomputed once per seed run. The first unfinished stage becomes active even before opening. Lock times belong to [matches](matches.md).
- Referenced participants or stages may be retained by [predictions](predictions.md), matches or [rankings](rankings.md). There are no join, leave, payment or payout endpoints.

## Verification

See [Go prerequisites](../commands/topics/go.md#postgresql-test-prerequisites). From `backend/` run `go test -race -mod=readonly -count=1 ./internal/handler ./internal/middleware -run 'TestGetAllTournaments|TestSelectTournament|TestGetUserInfo|TestLoadParticipant'`.

- [List](../../backend/internal/handler/tournament_test.go), [selection](../../backend/internal/handler/select_tournament_test.go) and [middleware](../../backend/internal/middleware/tournament_participant_test.go) tests cover filters, aggregation, access, identity isolation, write failures and snapshot stability.
- For seed changes check [stage timing](../../backend/seeds/development/tournament_stages_test.go), [stage persistence](../../backend/seeds/test/tournament_stages_postgres_test.go), [prizes](../../backend/seeds/test/tournaments_postgres_test.go) and [participants](../../backend/seeds/test/tournament_participants_postgres_test.go) including rollback and repeated runs.
