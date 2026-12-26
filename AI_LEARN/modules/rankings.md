# Rankings

Reviewed 2026-12-26 against migrations. The implemented scope is storage only.

## Purpose and ownership

Owns persisted participant rankings after a stage. There is no ranking model, repository, service, API, seed or production calculation.

## Source map

See [migration 16 up](../../backend/migrations/000016_create_participant_stage_rankings.up.sql) and [down](../../backend/migrations/000016_create_participant_stage_rankings.down.sql).

## Data and constraints

`participant_stage_rankings` references tournament_participants.id and tournament_stages.id without cascading deletion. The named composite primary key `pk_participant_stage_rankings` (participant_id, stage_id) allows one row per participant/stage. There is no separate id or identity sequence.

All eleven columns are required and have no defaults. INT stage_position and cumulative_position must be positive. INT stage_points, cumulative_points, stage_exact_scores, cumulative_exact_scores, stage_outcomes and cumulative_outcomes must be nonnegative. calculated_at is TIMESTAMP(6) without time zone and must be explicitly supplied as the latest calculation time.

Stage fields store results for that stage; cumulative fields describe the tournament through that stage, inclusive. Exact-score counts represent exact predictions; outcome counts exclude exact scores. These meanings are not calculated or cross-validated by the migration. It does not require cumulative values to exceed stage values or enforce uniqueness of positions, so tied positions are permitted.

The two nonunique B-tree indexes are `idx_rankings_stage_position` (stage_id, stage_position) and `idx_rankings_cumulative_position` (stage_id, cumulative_position). They support the stage and cumulative leaderboards respectively. Their stage_id prefix and the primary key's participant_id prefix also support FK lookups; no standalone duplicate indexes are needed.

Both migration directions are transactional. Rollback drops only participant_stage_rankings, automatically removing its indexes and constraints.

## Dependencies and limitations

[Tournaments](tournaments.md) owns participants and stages. Independent FKs do not guarantee that participant.tournament_id equals stage.tournament_id; direct SQL can store cross-tournament rows.

A future writer would need to validate both tournament IDs in the write, as the [prediction save path](predictions.md#tournament-consistency) does. Parent reassignment after commit would still need coordination. Neither protection is implemented for rankings.

## Verification

Use [disposable PostgreSQL](../commands/topics/docker.md) for up/down/reapply. Check the composite key, both indexes, positive positions, nonnegative totals, explicit timestamps, duplicate pairs, ties, FKs and preservation of parent rows. Include a direct cross-tournament pair to demonstrate the current limitation.
