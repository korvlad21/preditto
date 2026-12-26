# Predictions

Prediction saving added on 2026-11-24. Stage and match read APIs reviewed against source on 2026-11-23. Prediction schema reviewed on 2026-11-20.

## Purpose and scope

Owns prediction stage lookups, the stage match list with the current participant's predictions, single-match and batch prediction submission, predicted scores and stored calculation results. See the [API contract](../../backend/docs/predictions.md) and [prediction schema](../../backend/migrations/000015_create_predictions.up.sql).

All [prediction routes](../../backend/internal/router/prediction.go) require authentication, a loaded user and active participation in the selected tournament. The [handler](../../backend/internal/handler/prediction.go) passes the selected tournament ID and active participant ID through the [prediction service](../../backend/internal/service/prediction.go). Missing selection or active participation returns 404.

The [stage repository](../../backend/internal/repository/tournament_stage.go) counts matches and participant predictions for `get_stages` and `get_stage`. Its left joins retain empty stages. The list returns an ordered array and the single-stage lookup returns the same projection as an object.

`get_user_predictions` uses the [prediction repository](../../backend/internal/repository/predictions.go) to fetch a stage's matches, both teams and optional participant predictions in one query. The join on participant and match IDs yields at most one prediction per match. Matches are ordered by scheduled start and ID. An empty stage returns an empty array. Both single-stage routes return 404 for an unknown stage or one outside the selected tournament. The [HTTP integration test](../../backend/internal/handler/prediction_test.go) covers the three routes against PostgreSQL.

## Frontend stage selection

The [header](../../frontend/src/components/AppHeader/AppHeader.tsx) exposes Predictions when the current profile has a selected tournament. The protected [predictions page](../../frontend/src/pages/PredictionsPage/PredictionsPage.tsx) at `/predictions` waits for the profile and skips the [stage request](../../frontend/src/api/predictions.ts) without a selection. Missing selection or active participation links back to `/tournaments`. A server response of `TOURNAMENT_NOT_SELECTED` also clears stale selection in the client. Other load failures allow retry.

[StageGroups](../../frontend/src/pages/PredictionsPage/StageGroups.tsx) groups the single stage response locally. All active stages appear above the tabs in API order. Past includes finished and cancelled stages in reverse API order and opens by default when available. Upcoming keeps planned stages in API order and opens by default when there are no past stages. Empty groups have disabled tabs, and the tab bar is omitted when only active stages exist. Each tab previews three cards and keeps its own expansion state when switching tabs or languages.

[TournamentStageCard](../../frontend/src/components/TournamentStageCard/TournamentStageCard.tsx) receives values and a navigation callback. Progress is rounded to the nearest percent and is zero for stages without matches. Visible planned stages with a future opening share a local timer. Expiry removes the countdown without changing the server status or polling. Closing times belong to individual matches. Only stages with at least one match show the button that opens the protected stage page.

## Frontend stage editor

Reviewed on 2026-12-26 against the generated Swagger definitions and controlled browser responses. The [stage page](../../frontend/src/pages/PredictionStagePage/PredictionStagePage.tsx) at `/prediction/stage/:stageId` requests matches only after the stage lookup succeeds. Invalid or unavailable stages redirect to `/predictions`. Missing tournament selection or active participation redirects to `/tournaments`. These redirects replace the current history entry. Both prediction pages use [PredictionData](../../frontend/src/components/PredictionData/PredictionData.tsx) for profile readiness, selection, participation and retry. Changing user, tournament or stage discards the previous request and drafts.

[PredictionMatchList](../../frontend/src/components/PredictionMatchList/PredictionMatchList.tsx) supports `edit` and `readonly`. Only scheduled matches in active stages are editable in the UI, within the [opening and lock window](../../frontend/src/components/PredictionMatchList/predictionWindow.ts). This UI rule is stricter than the save endpoint for postponed and cancelled matches. Stage cards and match timers use [one clock](../../frontend/src/hooks/useClockUntil.ts). Finished matches show reported results and points in either mode. Missing scores and pending points remain distinct from zero.

The [editor hook](../../frontend/src/pages/PredictionStagePage/usePredictionEditor.ts) coordinates single and batch writes, prevents overlapping submissions and refreshes `get_user_predictions` after success or a batch rejection. [Draft selection and reconciliation](../../frontend/src/components/PredictionMatchList/predictionEditor.ts) use match IDs. New scores default to 0:0 and qualify for submission without input. Unchanged saved scores and unavailable matches are excluded. Counts reflect confirmed predictions. Unsubmitted and rejected drafts survive a refresh.

The [prediction client](../../frontend/src/api/predictions.ts) validates batch failure details before inferring which entries succeeded. The [error dialog](../../frontend/src/pages/PredictionStagePage/PredictionErrors.tsx) lists rejected matches and reasons before any access redirect. A failed read after a confirmed write preserves acknowledged scores and offers a read-only retry. Ambiguous responses trigger a check against server scores.

## Persistence and constraints

`predictions` has a BIGINT identity primary key and required FKs to tournament_participants.id and matches.id, without cascading deletion. UNIQUE (participant_id, match_id) allows one prediction per participant/match pair. Its index also supports participant lookups and FK checks; the separate match_id index supports match lookups and that FK. No duplicate participant_id index is needed.

Required SMALLINT home_score and away_score must be nonnegative. Nullable VARCHAR(20) result_type is CHECK-constrained to exact_score (exact score), outcome (correct outcome but not exact score) and missed (incorrect prediction). Nullable SMALLINT awarded_points must be nonnegative when present. result_type, awarded_points and calculated_at remain NULL when omitted, representing an uncalculated prediction. The schema permits these nullable fields independently; it does not calculate results or enforce their semantic consistency.

All timestamps use TIMESTAMP(6) without time zone. created_at and updated_at are required and default to CURRENT_TIMESTAMP; there is no automatic updated_at trigger. Both migration directions are transactional. Rollback removes only predictions, including its constraints, indexes and identity sequence.

## Dependencies and tournament consistency

[Tournaments](tournaments.md) owns participants and stages; [matches](matches.md) owns match references. A participant has tournament_participants.tournament_id; a match reaches its tournament through matches.stage_id -> tournament_stages.tournament_id. The two independent FKs in predictions verify existence, not equality of those tournament IDs. Cross-tournament predictions are therefore possible through direct SQL.

The [save endpoint](../../backend/docs/predictions.md#save-a-prediction) checks the active participant's user and tournament, the match's stage and tournament, and the UTC submission window in one SQL statement. A row lock on the participant serializes submissions even for a new prediction. Shared locks keep the match and stage stable while allowing other participants to save. The UPSERT checks the wall-clock deadline again after locking a conflicting prediction and updates its scores only while `calculated_at IS NULL`. Its `RETURNING` result determines success. A later reassignment of a match, stage or participant can change the tournament relationship after this statement commits.

The [batch endpoint](../../backend/docs/predictions.md#save-multiple-predictions) validates the whole request before processing. The service then calls the single-save repository method independently for each match, retaining successful writes and collecting failures.

## Development seed

The [development runner](../../backend/seeds/development/seed.go) runs the [prediction seed](../../backend/seeds/development/predictions.go) after matches in the shared transaction. It resolves active participants by tournament and username, and matches by tournament, stage code and team slugs. A batch upsert restores fixture scores except on matchday 7, where it keeps existing participant scores, and derives result fields from the persisted match. The [seed guide](../../backend/seeds/README.md#league-phase-predictions) describes coverage, points and how to extend the JSON for another matchday.

## Verification

The [card and group tests](../../frontend/tests/tournamentStageCard.test.mjs) cover progress, localized match counts, opening countdowns, group ordering, tab counts and previews. The [match list tests](../../frontend/tests/predictionMatchList.test.mjs) cover editing windows, time zones, missing and saved predictions, completed results, read-only rendering, authorized save payloads, partial failures and refresh recovery. See [frontend checks](../../frontend/README.md#local-development-and-checks).

The [prediction seed integration test](../../backend/seeds/test/predictions_postgres_test.go) checks the participant/match pairs, their scores and calculation fields, repeat-run identity and recalculation when a pending match finishes.

Use disposable PostgreSQL for migration up/down/reapply, valid and invalid values, FK/unique/check constraints, NULL defaults and parent-row preservation. Run the [save HTTP integration tests](../../backend/internal/handler/save_prediction_test.go) against disposable PostgreSQL for validation, access, timing, UPSERT and concurrent scoring/submission. See the [database command workflow](../commands/topics/docker.md).

Verified all fifteen migrations up/down/up; result types, NULL/defaults, timestamp precision and index definitions; 17 negative FK/unique/check/NOT NULL cases. Migration 15 rollback removed prediction objects while preserving participants and matches, and reapplied successfully. The proposed conditional insert accepted a same-tournament pair and rejected a cross-tournament pair; direct SQL still accepted a cross-tournament prediction, confirming the documented limitation. These checks used a disposable database, not the application database.
