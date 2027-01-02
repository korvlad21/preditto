# Predictions

Reviewed 2026-12-26 against source, schema and frontend tests.

## Purpose and ownership

Owns stage progress, match projections, participant predictions and outcome counts, the prediction editor, single and batch saves and stored results. See the [API contract](../../backend/docs/predictions.md) for payloads, timing and errors.

## Business rules

The server scopes reads and writes to the selected tournament and active participant. [Single saves](../../backend/docs/predictions.md#save-a-prediction) enforce the opening time and match lock. [Batch saves](../../backend/docs/predictions.md#save-multiple-predictions) can return errors after partial success. See [write consistency](#tournament-consistency).

### Frontend stage selection

The [header](../../frontend/src/components/AppHeader/AppHeader.tsx) exposes Predictions when the current profile has a selected tournament. Both protected [stage lists](../../frontend/src/pages/PredictionsPage/PredictionsPage.tsx) wait for the profile and skip the [stage request](../../frontend/src/api/predictions.ts) without a selection. Missing selection or active participation links back to `/tournaments`. A server response of `TOURNAMENT_NOT_SELECTED` also clears stale selection in the client. Other load failures allow retry.

At `/predictions`, [StageGroups](../../frontend/src/pages/PredictionsPage/StageGroups.tsx) groups the `get_stages` response locally. All active stages appear above the tabs in API order. Past includes finished and cancelled stages in reverse API order and opens by default when available. Upcoming keeps planned stages in API order and opens by default when there are no past stages. Empty groups have disabled tabs, and the tab bar is omitted when only active stages exist. Each tab previews three cards and keeps its own expansion state when switching tabs or languages.

At `/predictions/view`, the shared [StageGrid](../../frontend/src/pages/PredictionsPage/StageGrid.tsx) renders the entire `get_view_stages` response in API order. Cards show stage status and the number of finished matches and link to `/prediction/view/stage/:stageId`. The alias `/prediction/view` redirects to the list.

[TournamentStageCard](../../frontend/src/components/TournamentStageCard/TournamentStageCard.tsx) receives values and an action callback. Progress is rounded to the nearest percent and is zero for stages without matches. The creation page shows personal progress and offers the editor button only for stages with matches. Its visible planned stages with a future opening share a local timer. Expiry removes the countdown without changing the server status or polling. Closing times belong to individual matches.

### Finished matches

The [participant stage page](../../frontend/src/pages/PredictionStagePage/PredictionStagePage.tsx) requests `get_view_stage` and `get_finished_matches` in parallel. It shares the editor's panel, progress and scoring components. Invalid or unavailable stages and stages with `count_finished_matches < 1` redirect to `/predictions/view`. The [finished match grid](../../frontend/src/pages/PredictionStagePage/FinishedMatchGrid.tsx) preserves API order and displays scheduled times in the viewer's time zone. Missing scores display as dashes. Each card links to the [match page](../../frontend/src/pages/PredictionMatchPage/PredictionMatchPage.tsx) at `/prediction/view/match/:matchId`.

[MatchStatistics](../../frontend/src/pages/PredictionMatchPage/MatchStatistics.tsx) uses the full match counts from `get_match_predictions` regardless of player search or sorting. Outcome shares use all predictions. The accuracy bar uses only scored predictions (`exact_score`, `outcome` and `missed`) and shows the scored count when scoring is incomplete. With no scored predictions the bar stays empty and all three shares display zero.

### Frontend stage editor

The [stage page](../../frontend/src/pages/PredictionStagePage/PredictionStagePage.tsx) at `/prediction/stage/:stageId` requests matches only after the stage lookup succeeds. Invalid or unavailable stages redirect to `/predictions`. Missing tournament selection or active participation redirects to `/tournaments`. These redirects replace the current history entry. All prediction pages use [PredictionData](../../frontend/src/components/PredictionData/PredictionData.tsx) for profile readiness, selection, participation and retry. Changing user, tournament or stage discards the previous request and drafts.

[PredictionMatchList](../../frontend/src/components/PredictionMatchList/PredictionMatchList.tsx) supports `edit` and `readonly`. Only scheduled matches in active stages are editable in the UI, within the [opening and lock window](../../frontend/src/components/PredictionMatchList/predictionWindow.ts). This UI rule is stricter than the save endpoint for postponed and cancelled matches. Stage cards and match timers use [one clock](../../frontend/src/hooks/useClockUntil.ts). Finished matches show reported results and points in either mode. Missing scores and pending points remain distinct from zero.

The [editor hook](../../frontend/src/pages/PredictionStagePage/usePredictionEditor.ts) coordinates single and batch writes, prevents overlapping submissions and refreshes `get_user_predictions` after success or a batch rejection. [Draft selection and reconciliation](../../frontend/src/components/PredictionMatchList/predictionEditor.ts) use match IDs. New scores default to 0:0 and qualify for submission without input. Unchanged saved scores and unavailable matches are excluded. Counts reflect confirmed predictions. Unsubmitted and rejected drafts survive a refresh.

The [prediction client](../../frontend/src/api/predictions.ts) validates batch failure details before inferring which entries succeeded. The [error dialog](../../frontend/src/pages/PredictionStagePage/PredictionErrors.tsx) lists rejected matches and reasons before any access redirect. A failed read after a confirmed write preserves acknowledged scores and offers a read-only retry. Ambiguous responses trigger a check against server scores.

## Source map

All [prediction routes](../../backend/internal/router/prediction.go) require authentication, a loaded user and active participation in the selected tournament. The [handler](../../backend/internal/handler/prediction.go) passes the selected tournament ID through the [prediction service](../../backend/internal/service/prediction.go) and includes the active participant ID for personal reads and writes. Missing selection or active participation returns 404.

The [stage repository](../../backend/internal/repository/tournament_stage.go) counts matches and participant predictions for `get_stages` and `get_stage`. Its left joins retain empty stages. The list returns an ordered array and the single-stage lookup returns the same projection as an object.

[`get_view_stages`](../../backend/docs/predictions.md#list-stages-for-viewing-participants-predictions) and [`get_view_stage`](../../backend/docs/predictions.md#get-one-stage-for-viewing-predictions) share the stage repository's SQL and scanner for [ViewTournamentStage](../../backend/internal/model/tournament_stage.go). Both return the nullable opening time, scoring rules and counts of all and finished matches independently of stage status and prediction records. Only the list requires at least one finished match. The single-stage lookup preserves empty stages with both counts at zero.

The [prediction repository](../../backend/internal/repository/predictions.go) shares the `MatchWithTeams` projection and row scanner across both match lists and the single-match lookup. `get_user_predictions` includes all stage matches and joins at most one prediction per match for the active participant. [`get_finished_matches`](../../backend/docs/predictions.md#get-finished-matches) filters the match join by `finished` and never queries predictions.

[`get_finished_match`](../../backend/docs/predictions.md#get-one-finished-match) takes a match ID and returns the teams, match and stage ID and name in one query. Missing matches, matches outside the selected tournament and statuses other than `finished` all yield `MATCH_NOT_FOUND`. Stage status and prediction records do not affect this lookup.

[`get_match_predictions`](../../backend/docs/predictions.md#get-match-predictions) applies the same finished-match check in one query. The repository joins only predictions from active participants of the match's tournament. The left join preserves a visible match even when no predictions qualify. In one pass the service marks the viewer's row by participant ID, counts predicted outcomes from the scores and groups predictions by stored `result_type`. Predictions with a null result type count toward the total and predicted outcomes only.

Each match list uses one query ordered by scheduled start and match ID. A left join preserves the stage when no matches qualify, yielding an empty array. All single-stage reads return 404 for an unknown stage or one outside the selected tournament. The [HTTP integration test](../../backend/internal/handler/prediction_test.go) covers the stage and match reads against PostgreSQL.

[Request DTOs](../../backend/internal/dto/predictions), [response projections](../../backend/internal/model/prediction.go) and the [client](../../frontend/src/api/predictions.ts) connect the two layers.

## Data and constraints

[Predictions](../../backend/migrations/000015_create_predictions.up.sql) have a BIGINT identity key and non-cascading participant and match FKs. The unique participant/match index prevents duplicates and supports participant lookups. A separate match index supports reverse lookups.

Required SMALLINT home_score and away_score must be nonnegative. Nullable VARCHAR(20) result_type is CHECK-constrained to exact_score (exact score), outcome (correct outcome but not exact score) and missed (incorrect prediction). Nullable SMALLINT awarded_points must be nonnegative when present. result_type, awarded_points and calculated_at remain NULL when omitted, representing an uncalculated prediction. The schema permits these nullable fields independently; it does not calculate results or enforce their semantic consistency.

All timestamps use TIMESTAMP(6) without time zone. created_at and updated_at are required and default to CURRENT_TIMESTAMP; there is no automatic updated_at trigger. Both migration directions are transactional. Rollback removes only predictions, including its constraints, indexes and identity sequence.

## Dependencies and limitations

### Tournament consistency

[Tournaments](tournaments.md) owns participants and stages; [matches](matches.md) owns match references. A participant has tournament_participants.tournament_id; a match reaches its tournament through matches.stage_id -> tournament_stages.tournament_id. The two independent FKs in predictions verify existence, not equality of those tournament IDs. Cross-tournament predictions are therefore possible through direct SQL.

The [save endpoint](../../backend/docs/predictions.md#save-a-prediction) checks the active participant's user and tournament, the match's stage and tournament, and the UTC submission window in one SQL statement. A row lock on the participant serializes submissions even for a new prediction. Shared locks keep the match and stage stable while allowing other participants to save. The UPSERT checks the wall-clock deadline again after locking a conflicting prediction and updates its scores only while `calculated_at IS NULL`. Its `RETURNING` result determines success. A later reassignment of a match, stage or participant can change the tournament relationship after this statement commits.

The [batch endpoint](../../backend/docs/predictions.md#save-multiple-predictions) validates the whole request before processing. The service then calls the single-save repository method independently for each match, retaining successful writes and collecting failures.

### Development seed

The [development runner](../../backend/seeds/development/seed.go) runs the [prediction seed](../../backend/seeds/development/predictions.go) after matches in the shared transaction. It resolves active participants by tournament and username, and matches by tournament, stage code and team slugs. A batch upsert restores fixture scores except on matchday 7, where it keeps existing participant scores, and derives result fields from the persisted match. The [seed guide](../../backend/seeds/README.md#league-phase-predictions) describes coverage, points and how to extend the JSON for another matchday.

## Verification

The [card and group tests](../../frontend/tests/tournamentStageCard.test.mjs) cover progress, localized match counts, opening countdowns, group ordering, tab counts and previews. The [match list tests](../../frontend/tests/predictionMatchList.test.mjs) cover editing windows, time zones, missing and saved predictions, completed results, read-only rendering, authorized save payloads, partial failures and refresh recovery. See [frontend checks](../../frontend/README.md#local-development-and-checks).

The [prediction seed integration test](../../backend/seeds/test/predictions_postgres_test.go) checks the participant/match pairs, their scores and calculation fields, repeat-run identity and recalculation when a pending match finishes.

Run [save HTTP tests](../../backend/internal/handler/save_prediction_test.go) for batch validation, partial writes, access, deadline checks and concurrent scoring/submission. Use [disposable PostgreSQL](../commands/topics/go.md#postgresql-test-prerequisites) for HTTP and seed cases. For schema changes verify FK and score constraints, nullable results, mismatched tournament IDs, rollback and reapplication using the [database guide](../commands/topics/docker.md).
