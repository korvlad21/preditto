# Predictions

## List stages

`POST /api/predictions/get_stages` requires a Bearer access token and takes no path, query or body parameters. The API reads the tournament from the user's profile and counts predictions for the user's active participant record in that tournament.

HTTP 200 returns all stages, ordered by ascending sequence number and then stage ID. An empty tournament returns `{"success":true,"data":[]}`. Each stage includes the total number of its matches and the number of those matches with a prediction from this participant. Both counts include all match statuses. A stage with no matches has two zero counts. The opening timestamp can be null.

```json
{
  "success": true,
  "data": [{
    "id": 1,
    "tournament_id": 1,
    "code": "league_phase_1",
    "name": "Matchday 1",
    "stage_kind": "group",
    "sequence_no": 1,
    "status": "finished",
    "predictions_open_at": "2026-09-01T00:00:00Z",
    "outcome_points": 1,
    "exact_score_points": 3,
    "count_matches": 18,
    "count_predictions": 15
  }]
}
```

| HTTP | Error code | Condition |
| --- | --- | --- |
| 401 | UNAUTHORIZED | Missing or invalid access token |
| 404 | USER_NOT_FOUND | The authenticated user's account is missing |
| 404 | TOURNAMENT_NOT_SELECTED | The user's profile has no tournament selection |
| 404 | TOURNAMENT_PARTICIPANT_NOT_FOUND | No active participant record for this user and tournament |
| 500 | INTERNAL_ERROR | Internal lookup or processing failure |

## List stages for viewing participants' predictions

`POST /api/predictions/get_view_stages` requires a Bearer access token and active participation in the tournament selected in the user's profile. It takes no parameters or body. Client-supplied IDs are ignored.

HTTP 200 returns stages with at least one match whose status is `finished`, ordered by descending `sequence_no` and then ascending `id`. Eligibility depends only on match status, regardless of the stage status, timestamps, scores or saved predictions. Each stage includes the nullable opening time, scoring rules, the total across all match statuses (`count_matches`) and the finished subset (`count_finished_matches`). Both counts are positive in this list. The response contains no participant predictions or personal progress.

```json
{
  "success": true,
  "data": [{
    "id": 2,
    "tournament_id": 1,
    "code": "league_phase_2",
    "name": "Matchday 2",
    "stage_kind": "group",
    "sequence_no": 2,
    "status": "active",
    "predictions_open_at": "2026-09-01T00:00:00Z",
    "outcome_points": 1,
    "exact_score_points": 3,
    "count_matches": 18,
    "count_finished_matches": 9
  }]
}
```

If no stages qualify, the response is `{"success":true,"data":[]}`. Errors follow [List stages](#list-stages). Responses that reach the user loader include `Cache-Control: no-store`.

## Get one stage

`POST /api/predictions/get_stage` requires a Bearer access token and a JSON body such as `{"id":1}`. The `id` field is a required positive signed 64-bit integer. The API uses the user's selected tournament and active participant record in that tournament. Query parameters are ignored.

HTTP 200 returns the stage object directly in `data`. It has the same fields and count semantics as an item in the list. A stage without matches has zero matches and zero predictions. Responses that reach the user loader include `Cache-Control: no-store`.

| HTTP | Error code | Condition |
| --- | --- | --- |
| 400 | INVALID_REQUEST | Invalid JSON body or missing, null, nonpositive or invalid `id` |
| 401 | UNAUTHORIZED | Missing or invalid access token |
| 404 | TOURNAMENT_PARTICIPANT_NOT_FOUND | No active participant record for this user and tournament |
| 404 | USER_NOT_FOUND | The authenticated user's account is missing |
| 404 | TOURNAMENT_NOT_SELECTED | The user's profile has no tournament selection |
| 404 | TOURNAMENT_STAGE_NOT_FOUND | No stage with this ID in the selected tournament |
| 500 | INTERNAL_ERROR | Internal lookup or processing failure |

## Get one stage for viewing predictions

`POST /api/predictions/get_view_stage` requires a Bearer access token and active participation in the selected tournament. Send a JSON body such as `{"id":2}` with a positive int64 stage ID. Query parameters and client-supplied tournament and participant IDs are ignored.

HTTP 200 returns a single object in `data` with the same fields as an item in [the view stage list](#list-stages-for-viewing-participants-predictions). The lookup includes stages with no finished matches (`count_finished_matches` is zero). If the stage has no matches, both counts are zero. Validation, errors and cache headers follow [Get one stage](#get-one-stage). A missing stage or one outside the selected tournament returns HTTP 404 with `TOURNAMENT_STAGE_NOT_FOUND`.

## Get matches with my predictions

`POST /api/predictions/get_user_predictions` requires a Bearer access token and a JSON body such as `{"id":1}`. The required positive int64 `id` identifies a stage in the selected tournament. The API uses the active participant from the authenticated request. Client-supplied tournament and participant IDs are ignored.

On HTTP 200, `data` contains every match of the stage, ordered by `scheduled_start_at` ascending and then by match `id` ascending. An existing stage without matches returns `{"success":true,"data":[]}`.

| Field in each item | Contents |
| --- | --- |
| `match` | `id`, nullable `home_score` and `away_score`, `scheduled_start_at`, `prediction_lock_at`, nullable `actual_start_at` and `finished_at`, and `status`. Timestamps use RFC 3339. |
| `home_team`, `away_team` | Each contains `id`, `name`, nullable `short_name` and nullable `logo_url`. |
| `prediction` | `null` if this participant has no prediction for the match. Otherwise contains `id`, `home_score`, `away_score`, nullable `result_type` and nullable `awarded_points`. |

Validation, error codes and cache headers follow [Get one stage](#get-one-stage). Both an unknown stage and a stage from another tournament return HTTP 404 with `TOURNAMENT_STAGE_NOT_FOUND`.

## Get finished matches

`POST /api/predictions/get_finished_matches` requires a Bearer access token and active participation in the selected tournament. Send a JSON body such as `{"id":6}`, where `id` is the required positive int64 stage ID. Query parameters and client-supplied tournament or participant IDs are ignored.

HTTP 200 returns only matches with status `finished`, ordered by ascending `scheduled_start_at` and then `id`. Stage status, available scores, timestamps and saved predictions do not affect eligibility. Each item contains the same `match`, `home_team` and `away_team` fields as [Get matches with my predictions](#get-matches-with-my-predictions), including `prediction_lock_at`. The `prediction` field is omitted entirely. Unknown scores and actual start or finish times remain null.

```json
{
  "success": true,
  "data": [{
    "match": {
      "id": 31,
      "home_score": 1,
      "away_score": 0,
      "scheduled_start_at": "2026-11-25T21:00:00Z",
      "prediction_lock_at": "2026-11-25T20:55:00Z",
      "actual_start_at": "2026-11-25T21:01:00Z",
      "finished_at": "2026-11-25T22:52:00Z",
      "status": "finished"
    },
    "home_team": {"id": 5, "name": "Test team", "short_name": null, "logo_url": null},
    "away_team": {"id": 6, "name": "Away", "short_name": "AWY", "logo_url": "/away.png"}
  }]
}
```

An existing stage with no finished matches returns `{"success":true,"data":[]}`. An unknown stage or a stage outside the selected tournament returns HTTP 404 with `TOURNAMENT_STAGE_NOT_FOUND`. Validation, errors and cache headers follow [Get one stage](#get-one-stage). Use [get_view_stage](#get-one-stage-for-viewing-predictions) for stage details, match counts and scoring rules.

## Get one finished match

`POST /api/predictions/get_finished_match` requires a Bearer access token and active participation in the selected tournament. Send `{"id":42}` with a positive int64 **match ID**. Query parameters and client-supplied tournament or participant IDs are ignored.

HTTP 200 returns a single object in `data`. It has the same `match`, `home_team` and `away_team` fields and nullability as an item in [Get finished matches](#get-finished-matches), plus `stage` with only `id` and `name`. The match must have status `finished` regardless of stage status. No predictions are returned.

An unknown match, a match outside the selected tournament or any other match status returns HTTP 404 with `MATCH_NOT_FOUND`. Validation, access errors, internal errors and cache headers follow [Get one stage](#get-one-stage).

## Get match predictions

`POST /api/predictions/get_match_predictions` requires a Bearer access token and active participation in the selected tournament. Send `{"id":42}` with a positive int64 **match ID**. The request uses the same validation, tournament scope, cache headers and errors as [Get one finished match](#get-one-finished-match). Missing, unfinished and out-of-tournament matches return HTTP 404 with `MATCH_NOT_FOUND`. The server derives the tournament and current participant from the authenticated request.

HTTP 200 returns all saved predictions by currently active participants of the match's tournament. The viewer can read the list even if they did not submit a prediction. Rows are ordered by descending `awarded_points` (nulls last), then ascending `username` and `participant_id`. The list has no pagination or search. Only the viewer's own row has `is_current_user: true`.

```json
{
  "success": true,
  "data": {
    "statistics": {
      "count_predictions": 2,
      "home_win": 1, "draw": 1, "away_win": 0,
      "exact_score": 1, "outcome": 0, "missed": 1
    },
    "predictions": [
      {
        "participant_id": 11, "username": "Alex", "home_score": 2, "away_score": 1,
        "result_type": "exact_score", "awarded_points": 3, "is_current_user": false
      },
      {
        "participant_id": 12, "username": "Vlad", "home_score": 1, "away_score": 1,
        "result_type": "missed", "awarded_points": 0, "is_current_user": true
      }
    ]
  }
}
```

`statistics.count_predictions` is the number of returned predictions.

- Predicted scores determine `home_win`, `draw` and `away_win`, including predictions awaiting scoring.
- Stored `result_type` determines `exact_score` (exact score), `outcome` (correct outcome only) and `missed` (incorrect outcome). Predictions with a null result type are excluded from these three counts. The nullable `awarded_points` field does not affect these counts.

A finished match without eligible predictions returns `predictions: []` and all seven counts at zero.

## Save a prediction

`POST /api/predictions/save_prediction` requires a Bearer access token. Send a JSON object with all three integer fields.

```json
{"match_id":1,"home_score":2,"away_score":0}
```

`match_id` is a positive signed 64-bit integer. Both scores accept 0 through 32767 inclusive. Missing or null fields are invalid. The API uses the authenticated user's selected tournament and active participant record. It derives the match's tournament from its stage.

Submission opens at the stage's `predictions_open_at` (inclusive) and closes at the match's `prediction_lock_at` (exclusive), using the database clock and UTC fixture times. A null opening time keeps the stage closed. Live and finished matches are closed. Scheduled, postponed and cancelled matches use the same time window. A calculated prediction is final.

HTTP 200 returns `{"success":true}` after creating or updating the prediction. Repeated saves replace both scores and refresh the update timestamp. Result calculation owns `result_type`, `awarded_points` and `calculated_at`.

| HTTP | Error code | Condition |
| --- | --- | --- |
| 400 | INVALID_REQUEST | Invalid request body, field type, presence or range |
| 401 | UNAUTHORIZED | Missing or invalid access token |
| 404 | USER_NOT_FOUND / TOURNAMENT_NOT_SELECTED | Missing user or tournament selection |
| 404 | TOURNAMENT_PARTICIPANT_NOT_FOUND | Active participation is missing or has been revoked |
| 404 | MATCH_NOT_FOUND | Match is missing or belongs to another tournament |
| 409 | PREDICTIONS_NOT_OPEN | Stage opening time is missing or in the future |
| 409 | PREDICTION_LOCKED | Match is live or finished, or its deadline has arrived |
| 409 | PREDICTION_ALREADY_CALCULATED | The prediction has a calculation timestamp |
| 500 | INTERNAL_ERROR | Internal lookup or save failure |

## Save multiple predictions

`POST /api/predictions/save_predictions` uses the same Bearer authentication, selected tournament and active participant as the single save.

```json
{"predictions":{"17":{"match_id":17,"home_score":2,"away_score":0},"18":{"match_id":18,"home_score":1,"away_score":1}}}
```

Send a nonempty object keyed by the decimal representation of each nested match ID. Each entry uses the single-save field requirements and score ranges. Invalid input returns 400 `INVALID_REQUEST` before any writes. Access and middleware errors use the standard error envelope.

Each match is saved independently under the single-save eligibility rules. If every save succeeds the response is HTTP 200 with `{"success":true}`. Otherwise HTTP 422 lists only the failed matches using the single-save error codes. All successful writes persist. For example:

```json
{"success":false,"error":"PREDICTIONS_BATCH_REJECTED","details":[{"match_id":17,"error":"MATCH_NOT_FOUND"},{"match_id":18,"error":"PREDICTION_ALREADY_CALCULATED"}]}
```
