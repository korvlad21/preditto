# Preditto code review

Find defects, regressions and material departures from the requested behavior or project rules. Start with the supplied code or diff. Follow callers, consumers and tests only as far as needed to establish impact.

## Set the scope

- **PR, MR or branch** — identify the target and head. Review what the branch introduced from their merge base (`git diff <target>...<head>`).
- **Two explicit revisions** — compare the requested endpoints directly (`git diff <from> <to>`). For one commit, inspect its patch and identify the relevant parent for a merge.
- **Local changes** — use `git status --short`, `git diff --cached` and `git diff`. Inspect relevant untracked files separately and account for the combined result. Respect narrower requests such as staged changes only. Exclude unrelated edits and local secrets.
- **Supplied snippet or patch** — use the provided context. Identify any assumptions about surrounding code. Avoid attributing an issue to a change without a baseline.

Ask for clarification only if the intended scope or base cannot be determined reliably. If the selected diff is empty, report that and keep the requested scope.

Keep review-only tasks read-only under [AGENTS.md](../../../AGENTS.md), including project knowledge and generated files. Do not post findings externally without authorization. During self-review, address regressions within the original implementation scope and recheck the affected paths.

## Make two passes

1. **Requirements.** Compare the result with the user's request, acceptance criteria and any available ticket or PR description. Check completeness, unintended changes and negative cases. If requirements are missing or incomplete, continue with existing contracts, callers and tests. State what could not be checked.
2. **Project standards.** Follow the root and applicable local instructions, [coding conventions](../../../.aiassistant/rules/project.md) and [module index](../../../AI_LEARN/modules/index.md). Check the owning module against the source, including required documentation changes. Consult [architecture](../../../AI_LEARN/architecture.md) for shared or unfamiliar paths. Cite the specific rule or contract behind a finding.

## Check the affected paths

Select checks relevant to the change.

- **Go and access control.** Trace route registration through middleware, handler, service and repository. Check request validation, context propagation, parameterized SQL and error handling. Verify allowed and denied direct requests, including object ownership. Where applicable, check `RequireAuth` before `LoadUser`, role gates and participant scope in the selected tournament. Look for secrets or internal errors reaching clients or logs.
- **HTTP contracts.** Compare actual status codes, error details and payloads with the [response contract](../../../backend/docs/responses.md) and consuming client. Distinguish omitted data, `null`, empty arrays and zero. For API additions, changes or removals, check annotations, generated output and endpoint docs against the [Swagger rule](../../../AI_LEARN/index.md#api-documentation-maintenance).
- **PostgreSQL and integrations.** Check constraints in SQL, migration order and rollback on existing data, seed repeatability, concurrent writes and transaction boundaries. In auth transactions, verify writes use the callback repositories. Trace partial failure and retries across commits and external effects such as email.
- **Performance.** Look for extra queries per row, unbounded reads, lock contention, repeated requests or unnecessary renders. Explain which input or workload increases the cost. Distinguish estimates from measurements.
- **Readability and maintenance.** Check naming, control flow, duplication and responsibility boundaries against nearby code. Recommend a focused refactor when it makes a concrete risk or maintenance burden easier to address.

### User journey

Trace the relevant action from the React screen through the API to the persisted result and back. Check affected roles, loading, empty, error and retry states where applicable. For example, a [batch prediction save](../../../backend/docs/predictions.md#save-multiple-predictions) can return HTTP 422 after some writes succeed. Check that the UI preserves rejected drafts, respects match locks and avoids resubmitting unchanged successful entries.

Apply the [localization rules](../../../AGENTS.md#frontend-localization) to both Russian and English. Check dictionary keys and interpolation variables, accessible labels, translated errors and locale formatting. Switch languages with a partially filled form and a visible error when runtime verification is available.

## Verify and report

Use the [command workflow](command-workflow.md) and [command index](../../../AI_LEARN/commands/index.md) for targeted checks without auto-fixes or writes to the checkout or shared data. Check that tests exercise the changed behavior and relevant failures. Where feasible, compare a failing check with the base under equivalent conditions. Mark pre-existing failures separately. Skipped database tests provide no database evidence.

Lead with findings in descending order of impact. Merge duplicates by root cause. For each finding give the severity, a precise `file:line` or snippet location, the triggering condition, the consequence, supporting evidence and a practical correction or regression test. Be objective and constructive. Separate optional improvements from defects.

Close with the reviewed revisions or scope, checks run, results and material gaps. Distinguish source inspection, test results and observed application behavior. If no actionable findings remain, say so explicitly and identify any unverified risks.
