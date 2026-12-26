# Project knowledge workflow

Follow [AGENTS.md](../../../AGENTS.md) for authorization and maintenance triggers. Analysis-only work reports discrepancies without editing files.

## Load and verify

Choose a [functional owner](../../../AI_LEARN/modules/index.md). Follow its source map to the relevant callers, tests, SQL and client behavior. Separate implementation facts, confirmed execution and proposals. Load only the necessary sections.

## Module outline

Use one English document per implemented module. Use these headings when applicable and omit empty sections. Link [endpoint contracts](../../../backend/docs) and [check procedures](../../../AI_LEARN/commands/index.md) instead of copying them.

```markdown
# Module name

Reviewed YYYY-MM-DD against the named sources or checks. State the scope of execution.

## Purpose and ownership
Boundaries, task triggers and contract links.

## Business rules
Authorization, state transitions, errors, edge cases and frontend behavior.

## Source map
Direct links to entry points, implementation, consumers and models.

## Data and constraints
Owned schema, keys, enforced rules and deletion behavior.

## Dependencies and limitations
Other owners, concurrency limits, seed identity and repeat behavior.

## Verification
Tests, prerequisites, expected outcomes and gaps.
```

Use [Teams](../../../AI_LEARN/modules/teams.md) as an example. Keep stable headings for inbound links. An edit date alone says nothing about verification.

## Consistency check

1. Identify the changed fact and its canonical owner. For a new module add a row with task triggers and dependencies to the module index.
2. Search active documents for the affected symbol, route, old behavior or assumption. Check relevant indexes, shared architecture, client consumers and active risks. Follow [API maintenance](../../../AI_LEARN/index.md#api-documentation-maintenance) for API changes.
3. Update only affected statements and links. Prefer links to a specific section for shared facts. Preserve dated historical evidence.
4. Run [documentation checks](../../../AI_LEARN/commands/index.md#documentation) and inspect the diff. Verify source names, SQL constraints, commands and runtime claims manually. Check for accidental secrets and unrelated changes.

## State and handoff

- [Active risks](../../../AI_LEARN/system_state.md) holds unresolved risks with evidence and a next action. Remove resolved items.
- [Current iteration](../../../AI_LEARN/current_iteration.md) holds one significant handoff. Replace it on the next one. Preserve useful prior facts once in the owning module or dated archive.
- Keep reusable command lessons in their topic and private observations in ignored `AI_USER_LEARN`. Avoid per-task logs and automatic archive creation.
