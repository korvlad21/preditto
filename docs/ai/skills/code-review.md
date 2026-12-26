# Preditto code review

Find defects, regressions and material departures from the requested behavior or project rules. Start with the supplied code or diff. Follow callers, consumers and tests only as far as needed to establish impact.

## Set the scope

- **PR, MR or branch** — identify the target and head. Review what the branch introduced from their merge base (`git diff <target>...<head>`).
- **Two explicit revisions** — compare the requested endpoints directly (`git diff <from> <to>`). For one commit, inspect its patch and identify the relevant parent for a merge.
- **Local changes** — use `git status --short -uall`, `git diff --cached` and `git diff`. Inspect relevant untracked files separately and account for the combined result. Respect narrower requests such as staged changes only. Exclude unrelated edits and local secrets.
- **Supplied snippet or patch** — use the provided context. Identify any assumptions about surrounding code. Avoid attributing an issue to a change without a baseline.

Clarify only ambiguous scope or base. Report an empty diff without widening the scope. Inspect callers and tests at the reviewed revision (for example `git show <head>:<path>`). Before attributing a run to that revision, verify the checkout, staged and working changes and relevant untracked files. If they differ, label the tested state separately or rely on source inspection.

Follow [AGENTS.md](../../../AGENTS.md) for authorization. Keep standalone reviews read-only and do not publish findings without permission. In self-review, correct regressions within the authorized scope and recheck affected paths.

## Make two passes

1. **Requirements.** Compare the result with the user's request, acceptance criteria and any available ticket or PR description. Check completeness, unintended changes and negative cases. If requirements are missing or incomplete, continue with existing contracts, callers and tests. State what could not be checked.
2. **Project standards.** Check applicable [conventions](../../../.aiassistant/rules/project.md), [module rules](../../../AI_LEARN/modules/index.md) and contracts against the reviewed code. Use the [consistency check](memory-workflow.md#consistency-check) to spot outdated descriptions of changed behavior. Cite the rule or contract behind each finding.

## Check the affected paths

Select checks relevant to the change.

- **Go and access control.** Trace route registration through middleware, handler, service and repository. Check request validation, context propagation, parameterized SQL and error handling. Verify allowed and denied direct requests, including object ownership. Where applicable, check `RequireAuth` before `LoadUser`, role gates and participant scope in the selected tournament. Look for secrets or internal errors reaching clients or logs.
- **HTTP contracts.** Compare actual status codes, error details and payloads with the [response contract](../../../backend/docs/responses.md) and consuming client. Distinguish omitted data, `null`, empty arrays and zero. For API additions, changes or removals, check annotations, generated output and endpoint docs against the [Swagger rule](../../../AI_LEARN/index.md#api-documentation-maintenance).
- **PostgreSQL and integrations.** Check constraints in SQL, migration order and rollback on existing data, seed repeatability, concurrent writes and transaction boundaries. In auth transactions, verify writes use the callback repositories. Trace partial failure and retries across commits and external effects such as email.
- **Performance.** Look for extra queries per row, unbounded reads, lock contention, repeated requests or unnecessary renders. Explain which input or workload increases the cost. Distinguish estimates from measurements.
- **Readability and maintenance.** Check naming, control flow, duplication and responsibility boundaries against nearby code. Recommend a focused refactor when it makes a concrete risk or maintenance burden easier to address.

### User journey

Trace the relevant action from the React screen through the API to the persisted result and back. Check affected roles, loading, empty, error and retry states where applicable. For example, a [batch prediction save](../../../backend/docs/predictions.md#save-multiple-predictions) can return HTTP 422 after some writes succeed. Check that the UI preserves rejected drafts, respects match locks and avoids resubmitting unchanged successful entries.

Use the [frontend map](../../../AI_LEARN/frontend.md) for shared consumers and [localization checks](../../../AI_LEARN/modules/localization.md#verification) for both languages.

## Verify and report

Select [targeted checks](../../../AI_LEARN/commands/index.md) without auto-fixes or writes to the checkout or shared data. Verify that tests exercise relevant failures. Where feasible, compare failing tests with the base under equivalent conditions. Separate pre-existing failures and skipped checks.

Lead with actionable findings, highest impact first. Merge duplicates by root cause.

| Severity | Impact |
| --- | --- |
| P0 | Release blocker, such as serious data loss or unauthorized access |
| P1 | Major failure of a core user journey |
| P2 | Reproducible defect in a limited scenario |
| P3 | Minor defect with a concrete consequence |

Give a precise `file:line` or snippet location, trigger, consequence, evidence and a practical correction or regression test. Be objective and constructive. Keep optional refactors separate. If there are no actionable findings, say so. Close with scope, checks, results and material gaps, distinguishing source inspection, tests and observed application behavior.
