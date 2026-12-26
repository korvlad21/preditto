# PostgreSQL migrations

Run these commands from the project root with Docker Compose and the existing `.env` file.

## Automatic startup

```sh
docker compose up -d --build
```

Compose waits for the PostgreSQL healthcheck, runs the one-shot `migrate` service with `up`, runs the [seed service](../seeds/README.md), then starts the backend only after both services succeed. A migration or seed failure blocks backend startup. Migrations are not run by the Go application.

The service mounts this directory read-only and maps the existing `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_SSLMODE` variables to the driver's `PG*` variables. Credentials are not embedded into a URL. The host must resolve from inside the Compose network (normally `postgres`).

## Manual commands

Apply all pending migrations:

```sh
docker compose run --rm migrate up
```

Roll back the last migration:

```sh
docker compose run --rm migrate down 1
```

Show the current version:

```sh
docker compose run --rm migrate version
```

`down 1` rolls back the highest applied migration: at version 12 it removes tournament prize rules. Rolling back version 1 removes `users`, its data, identity sequence, trigger and trigger function. Check the current version and dependency order first; use disposable databases for rollback verification. Stop backend writers before rolling back a live database. A later `up` reapplies pending migrations. After adding migration files while the application is already running, use the manual `up` command or recreate the migration service; restarting only the backend does not run migrations.

## First migration

`000001_create_users.up.sql` creates `users` with a PostgreSQL identity primary key, unique username and email, required fields, and microsecond-precision timestamps. A `BEFORE UPDATE` trigger assigns `CURRENT_TIMESTAMP` to `updated_at` on every row update. PostgreSQL's `CURRENT_TIMESTAMP` is the transaction start time, so updates within the same transaction may have identical timestamps.

Both directions use a transaction. The down migration removes the table before its dedicated trigger function; dropping the table removes its trigger and identity sequence automatically.

References: [migrate CLI](https://github.com/golang-migrate/migrate/blob/v4.20.1/cmd/migrate/README.md), [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/), [PostgreSQL trigger functions](https://www.postgresql.org/docs/current/plpgsql-trigger.html).

## User info rollback

`000004_create_user_info.up.sql` creates the table, its update trigger, and the trigger function in one transaction. Its down migration explicitly drops the trigger, then the table, then the function. `IF EXISTS` also supports databases where the trigger or function was not created.

## Countries

Migration 000002 creates countries with a required, UNIQUE short_name. Migration 000003 then creates teams with a required country code referencing countries.short_name. Both tables must exist before the seed service runs. Rolling back 000003 removes teams before rolling back 000002 removes countries.

## Current baseline

Use the numbered up/down pairs in [this directory](./) for the available versions and `migrate version` for an environment's applied version. A version number alone cannot confirm which revision of an edited baseline was applied.

Migration 17 adds the `password_resets` table for code and token storage described in the [auth module](../../AI_LEARN/modules/auth.md#data-and-constraints). Rolling it back drops the table and leaves user accounts and refresh sessions intact. If a database already applied the original code-only revision of migration 17, `up` will skip the revised file. A local database with an empty `password_resets` table can reapply migration 17 with `down 1` followed by `up` after confirming the current version is 17. A populated table requires a data-preserving schema update.

Migration 13 creates tournament stages with CHECK-constrained VARCHAR status/kind fields; migration 14 creates matches referencing stages and teams; migration 15 creates predictions referencing participants and matches; migration 16 creates participant stage rankings referencing participants and stages. Migration 13 omits the obsolete stage prediction closing timestamp and its check. Inspect older installations for both and plan a data-preserving transition if present. Rollback removes rankings before predictions, predictions before matches, and matches before stages. The [architecture](../../AI_LEARN/architecture.md) and [module index](../../AI_LEARN/modules/index.md) map migrations to functional ownership. Migrations 4 and 10 were revised to add selected tournament storage and its FK; an existing database with the older applied files will not receive these changes through normal `up`. Inspect actual schema/version and plan an explicit transition for shared databases. Use a new numbered pair for future changes to an applied schema.
