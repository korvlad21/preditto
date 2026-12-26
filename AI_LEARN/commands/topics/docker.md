# Docker and PostgreSQL

Run Compose commands from the project root. Confirm the selected Docker context/project and intended database before operations. Read [setup](../../../README.md), [.env.example](../../../.env.example) and [Compose](../../../docker-compose.yaml); use `docker compose config --quiet` to validate configuration without dumping secrets.

<a id="pattern-20260912-001"></a>
## Startup and database commands

The dependency chain is PostgreSQL healthy -> migrate successful -> seed successful -> backend. The frontend depends on the backend. Seeds restore configured development fields and passwords; startup is not a read-only validation.

Use the canonical [migration guide](../../../backend/migrations/README.md) for up/version/down and [seed guide](../../../backend/seeds/README.md) for repeat-run behavior. Restarting the backend alone does not rerun migrations or seeds. If startup stops, inspect the failed dependency's logs before changing migration metadata.

The migration service uses `postgres:///` with PG* environment variables. Keep the trailing slash: historical `postgres://` was normalized into invalid connection syntax. Do not construct a credential-bearing URL just to work around this.

Quote the complete `NAME=value` argument when passing a test DSN with `?` to `docker run -e` from zsh. An unquoted `?sslmode=disable` produced `no matches found` before Docker ran during stage-seed verification (2026-11-17). Quoting the environment argument allowed the disposable PostgreSQL tests to run and pass. Keep real credentials out of command logs.

<a id="pattern-20260915-001"></a>
## Applied schema and recovery

For a fresh disposable PostgreSQL container, probe `pg_isready -h 127.0.0.1` inside the container and use the same TCP host for `psql`. A Unix-socket readiness check can succeed against the image's temporary initialization server, then an immediate migration connection can fail when that server stops (`No such file or directory` for the socket). TCP readiness avoids this initialization race; verified with the full migration 1-14 up/down/up cycle on PostgreSQL 18.6.

Normal `up` applies pending versions. Check the [baseline exceptions](../../../backend/migrations/README.md#current-baseline) for edited files, including password recovery. For an applied/shared schema add a new numbered up/down pair. Create referenced tables first and drop dependents first on rollback.

Read the current version and inspect affected objects/data before diagnosing a dirty schema. `force` changes version metadata only: it neither repairs SQL nor restores data. Historical force/drop/renumbering commands in the [archive](../../archive/command-history.md) describe specific old states, not reusable recovery recipes.

Calculate rollback counts from the actual applied version. `down 1` rolls back that version, which can destroy data. Stop writers before an authorized rollback. Verify up/down/reapply with disposable PostgreSQL and check parent data after rollback.

When recreating application services, run concurrent validation in a separate one-off container. An exec-based Go check in the backend was terminated with exit 137 when that service was recreated during stage-seed verification (2026-11-17). The separate test container avoids that lifecycle dependency.
