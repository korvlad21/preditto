# Functional modules

Choose by behavior across layers. Follow related links only for affected dependencies.

| Task triggers | Owner | Related context |
| --- | --- | --- |
| Language selection, translations, errors, dates, numbers, currency | [Localization](localization.md) | [Frontend](../frontend.md#shared-ui-and-notifications) |
| Registration, login, JWT, refresh, logout, password recovery | [Auth](auth.md) | Users for registration, Email for delivery, [client sessions](../frontend.md#api-and-sessions) |
| SMTP configuration, TLS, MIME, login and recovery mail, test sends | [Email](email.md) | Auth for delivery timing and failures |
| Profiles, avatars, CurrentUser, roles, selection storage | [Users](users.md) | Auth, Teams, Tournaments |
| Teams, countries, filters, favorite lookup, logos and reference seeds | [Teams](teams.md) | Users for favorite writes |
| Listing, selection, active participation, prizes, stages and seeds | [Tournaments](tournaments.md) | Users for profile writes, Predictions for stage access |
| Fixtures, scheduling, scores, lock times and match seeds | [Matches](matches.md) | Tournaments, Teams |
| Stage list and editor, countdowns, single and batch saves, partial failures, drafts, participant predictions, outcome counts, result fields and fixtures | [Predictions](predictions.md) | Tournaments, Matches, Teams, Users, Localization |
| Stage and cumulative positions, totals, leaderboard indexes | [Rankings](rankings.md) | Tournaments, Predictions |

For shared routing, session state, requests and notifications use the [frontend map](../frontend.md). For common middleware or envelopes use [architecture](../architecture.md#request-flow) and affected contracts. Development seed scoring does not imply a production scoring or payment module.

## Adding or splitting documentation

Use the [module outline](../../docs/ai/skills/memory-workflow.md#module-outline). Split only when independent behavior warrants separate routing. Keep inbound links working.
