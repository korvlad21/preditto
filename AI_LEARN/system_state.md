# Active risks and next steps

Reviewed 2026-12-26 from source and test definitions. Deployed schemas and clients were not inspected.

| Risk | Next step |
| --- | --- |
| Applied baselines may differ from checked-in migrations | Inspect actual columns and constraints against [baseline exceptions](../backend/migrations/README.md#current-baseline), especially reset-token storage. Plan a data-preserving transition for shared data. |
| Avatar persistence and orphaned files | Confirm the [upload mount and production hosting](../backend/docs/user.md#upload-an-avatar). Reconcile unreferenced files separately after crashes or uncertain commits. |
| Full seed race test is timing-sensitive | Replace the [fixed timestamp window](commands/topics/go.md#known-seed-race-limitation) with execution bounds in a scoped change. |
| External client compatibility is unknown | Verify any independently deployed consumer against the [envelope rules](../backend/docs/responses.md#client-migration) before rollout. The [bundled client](frontend.md#api-and-sessions) already uses these envelopes. |
| Development seed reruns can overwrite existing data | Verify the intended database, literal favorite IDs and affected [account](../backend/seeds/README.md#accounts-and-roles) and [prediction](../backend/seeds/README.md#league-phase-predictions) fields first. |
| Provisional stage times and static fixtures | Reconcile [round estimates](../backend/seeds/README.md#tournament-stages) and [match snapshots](../backend/seeds/README.md#league-phase-matches) before relying on exact prediction windows. |
