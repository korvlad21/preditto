# Project knowledge

[AGENTS.md](../AGENTS.md) owns workflow rules. Start with the [module index](modules/index.md) for functional tasks. Read only the sections relevant to the change.

| Need | Source |
| --- | --- |
| Layer boundaries, requests, transactions, startup | [Architecture](architecture.md) |
| Routing, sessions, shared UI, notifications | [Frontend](frontend.md) |
| HTTP envelopes and endpoint guides | [Response contract](../backend/docs/responses.md) |
| Checks, builds, Docker and PostgreSQL | [Check selection](commands/index.md) |
| Environment and startup | [Setup](../README.md#development-with-docker-compose) |
| Unresolved risks or latest handoff | [Active risks](system_state.md) · [Current iteration](current_iteration.md) |
| Historical decisions | Search [dated iterations](archive/) by subject or [command history](archive/command-history.md) by failure ID or check date |

## API documentation maintenance

For every API addition, change or removal, update handler annotations, DTO/model schemas and affected [endpoint contracts](../backend/docs). Check parameters, validation, authorization, status codes, errors, envelopes and nullability. Remove obsolete operations. Run `make swagger` then `make swagger-check` and include the generated file in the change. Create a Git commit only when authorized. See [Swagger ownership](../backend/docs/swagger.md#source-ownership).
