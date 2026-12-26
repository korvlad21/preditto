# Current iteration

2026-12-26

## Prediction stage editor

The [stage editor](modules/predictions.md#frontend-stage-editor) saves individual and multiple predictions, including initial 0:0 scores. Controlled browser responses covered both languages, mobile and desktop layouts, opening and locking, loading, empty results, partial saves, error dialogs, access redirects and refresh retries. The stage group test for the default upcoming tab already failed before this change.

## Previous iteration · 2026-12-21

### Prediction stage selection

The [stage selection page](modules/predictions.md#frontend-stage-selection) is available at `/predictions`. Browser verification used the Go API and disposable PostgreSQL with development data for login, tournament selection, empty and populated stage lists. Controlled responses covered errors, retry and countdown expiry.

## Previous iteration · 2026-12-11

### Email password recovery

The [auth contract](../backend/docs/auth.md#password-recovery) documents the three public routes. The frontend completes all steps at `/forgot-password`. Recovery uses the revised migration 17 and the existing SMTP configuration.

[Recovery integration tests](../backend/internal/handler/password_reset_postgres_test.go) passed against disposable PostgreSQL with the race detector, including concurrent requests, expiration, replay, email changes and transaction rollback. A browser run exercised the complete flow with a local TLS SMTP server and a disposable account, including clipboard input and login with the changed password.

## Previous iteration · 2026-11-24

### Single-match predictions

The [save endpoint](../backend/docs/predictions.md#save-a-prediction) creates and updates predictions using the authenticated selection and active participant. The [predictions module](modules/predictions.md) covers the write window, locking and ownership of calculation fields.

The full Go suite passed against disposable PostgreSQL 18.6. The [HTTP integration tests](../backend/internal/handler/save_prediction_test.go) also passed with the race detector in a non-UTC database session. They exercise parallel first saves, calculation and access revocation during a save, and expiration while waiting for a row lock. Swagger generation and route coverage passed.
