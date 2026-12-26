# AGENTS.md

## Scope and invariants

- Understand the request, inspect relevant code, make minimal authorized changes and verify them. Keep unrelated work intact. Do not expand the task or repeat a failed approach without a new hypothesis.
- Analysis-only tasks and standalone reviews are read-only. Report discrepancies and recommendations, including documentation drift. Evidence, examples and command recipes never grant permission to act.
- Use source and SQL for implementation facts. Only confirmed executions establish runtime behavior.
- Write instructions and knowledge in English. Verify UTF-8 before and after text edits. Never store secrets. Keep shared facts in `AI_LEARN` and private environment details in ignored `AI_USER_LEARN`.

## Load only relevant context

1. Read this file and [coding conventions](.aiassistant/rules/project.md). Read applicable local `AGENTS.md` files before working in their subtrees. Reuse unchanged instructions within the session.
2. Use the [knowledge index](AI_LEARN/index.md) and [module index](AI_LEARN/modules/index.md) to identify owners. Read the relevant sections and verify them against affected sources and tests before implementation.
3. For unfamiliar or cross-cutting work, consult [architecture](AI_LEARN/architecture.md). Use the [frontend map](AI_LEARN/frontend.md) for shared UI or client behavior. Follow links selectively. Open archives or private context only for a specific historical or local question.

## Mandatory module maintenance

- When an authorized change alters business rules, API behavior, schema, models, constraints, dependencies or source ownership, update the owning module in the same change. Keep detailed HTTP contracts in `backend/docs` and apply the [Swagger rule](AI_LEARN/index.md#api-documentation-maintenance).
- For each new functional module, create its [module document](docs/ai/skills/memory-workflow.md#module-outline) and register its task triggers and dependencies in the module index. Skip placeholders for planned features. Update shared architecture or conventions only when they change.

## Frontend localization

Every new or changed frontend feature must support all languages (currently Russian and English), including accessibility labels, validation, API errors and notifications. Reuse [dictionary keys](frontend/src/i18n/) and translate at render time to preserve form state. Follow [localization](AI_LEARN/modules/localization.md) for rendering, formatting and content rules. Check dictionary parity and the affected screens in both languages.

## Conditional workflows

- Use [`$preditto-code-review`](.agents/skills/preditto-code-review/SKILL.md) for code reviews and before handing off changes to access control, schema, data writes, background work, external integrations or shared contracts.
- For text edits use [encoding-safe editing](docs/ai/skills/encoding-safe-editing.md).
- For nontrivial commands and unexpected failures use the [command workflow](docs/ai/skills/command-workflow.md). Routine reads and searches need no command preflight.
- For research, documentation and significant handoffs use the [knowledge workflow](docs/ai/skills/memory-workflow.md).

## Completion

Choose [targeted checks](AI_LEARN/commands/index.md). Report what ran, what skipped and what remains unverified. A skipped integration test establishes no database behavior. Record reusable failures once when documentation changes are authorized. Update active risks only when they change and replace the current iteration only for a significant handoff.
