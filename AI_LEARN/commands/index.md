# Commands and verification

Select the narrowest checks that cover the behavior. Use the [command workflow](../../docs/ai/skills/command-workflow.md) for nontrivial operations. Routine reads and searches need no preflight.

| Change | Check | Instructions |
| --- | --- | --- |
| Go handlers or services | HTTP contract, errors, middleware and affected packages | [Go](topics/go.md#toolchain-and-targeted-checks) |
| Authentication | Allow/deny, sessions, rollback, concurrency and race checks | [Auth](../modules/auth.md#verification) |
| Repository or SQL | Real constraints, failure and transaction paths on disposable PostgreSQL | [Test DSNs](topics/go.md#postgresql-test-prerequisites) |
| Migration | Up/down/reapply, data preservation and FK order | [Schema checks](topics/docker.md#applied-schema-and-recovery) |
| Seeds | Identity on repeat runs, restored fields and rollback | [Seed tests](../../backend/seeds/README.md#verification) |
| API | Endpoint contract, consumers, Swagger and Markdown coverage | [API rule](../index.md#api-documentation-maintenance) · [Docs](#documentation) |
| Mail | Isolated SMTP, cancellation, errors and delivery timing | [Mail tests](topics/go.md#smtp-module-checks) |
| Frontend | Relevant Node tests, build, lint and browser scenarios | [Frontend checks](../../frontend/README.md#local-development-and-checks) |
| Localization | Keys, variables, tags, language switch and form state | [Language checks](../modules/localization.md#verification) |
| Compose | Project, mounts, dependencies, readiness and target | [Startup](topics/docker.md#startup-and-database-commands) |

## Documentation

From the root run `make docs-check` (Git and Python 3.8+) and `git diff --check`. The [offline check](../../docs/ai/check_docs.py) covers UTF-8, active local Markdown links and anchors, module registration and HTTP method/path coverage against checked-in Swagger. Review changed facts against source and inspect new files too. Documentation-only changes need no service startup. [Historical commands](../archive/command-history.md) are for investigation only.
