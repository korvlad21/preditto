# Users

Reviewed 2026-12-26 against source, schema and tests.

## Purpose and ownership

Owns accounts, profiles, request snapshots, role assignments and selected tournament storage. [Auth](auth.md) owns credentials and [tournaments](tournaments.md) coordinates selection. See the [user contract](../../backend/docs/user.md) for payloads, validation and errors.

## Business rules

- Reads use the authenticated identity. One query loads account creation time, nullable profile fields and all role codes ordered by code. A LEFT JOIN and ARRAY subquery preserve roles without a profile and avoid multiplying rows. No roles yields `[]`.
- Updates require the owner or an admin. Missing profiles are created. Credentials, status, roles and selection are preserved. After commit self-updates refresh the shared snapshot. Admins editing others keep their own snapshot.
- [AvatarStore](../../backend/internal/service/avatar.go) decodes bounded PNG/JPEG uploads, writes UUID-named JPEGs and stores `/users/<uuid>.jpg` in SQL. JSON may retain the current URL or clear it. Known SQL failures remove new files. Uncertain commits retain both. After confirmed changes remove the previous managed JPEG only if unshared. Log cleanup failures. See [hosting and recovery](../../backend/docs/user.md#upload-an-avatar).

### Frontend profile editing

[Profile](../../frontend/src/pages/ProfilePage/ProfilePage.tsx) and [editing](../../frontend/src/pages/ProfileEditPage/ProfileEditPage.tsx) at `/profile` and `/profile/edit` use the [current user](../frontend.md#routing-and-state), including for admins. Login is read-only. Saving requires a change and completed [avatar validation](../../frontend/src/components/AvatarUpload/AvatarUpload.tsx). [updateProfile](../../frontend/src/api/user.ts) sends ID, email and changed fields. It omits unchanged avatars and unresolved favorites. Uploads use multipart and other edits use JSON. On success update shared state and return to the profile.

### Current-user snapshot

`RequireAuth` establishes UserIDKey; `LoadUser` then calls UserService.GetUserInfo once and stores a shared `*model.UserInfo` in Gin context. `UserHandler` reads `middleware.CurrentUser` without another database query. The chain is attached in [main.go](../../backend/cmd/api/main.go) and shared with tournament routes.

A missing account produces USER_NOT_FOUND. A missing `user_info` row is allowed for reads: the LEFT JOIN returns null profile fields. Empty strings stay distinct from null. Snapshots are loaded on each request, so committed selection and role changes are visible with the same access token on a subsequent request. Concurrent writes after loading do not change the current snapshot. After a successful profile write, handlers must update the shared snapshot if later consumers need the changed value. A failed write must not update it.

The snapshot is not itself a tournament-membership or role authorization check. [RequireRole](../../backend/internal/middleware/role.go) runs after RequireAuth and LoadUser, checks an exact role code in the shared snapshot without database queries, returns 403 FORBIDDEN for a missing role, and fails closed with 401 UNAUTHORIZED if the snapshot is absent. Registration uses it with RoleCodeAdmin. LoadUser does not reject BLOCKED status. Access-token lifetime and blocking policy are documented in auth.

## Source map

- [User routes](../../backend/internal/router/user.go), [handler](../../backend/internal/handler/user.go), [service](../../backend/internal/service/user.go), [repository](../../backend/internal/repository/user.go).
- [Update handler](../../backend/internal/handler/update_user.go), [request DTO](../../backend/internal/dto/users/request.go), [avatar storage](../../backend/internal/service/avatar.go) and [update HTTP tests](../../backend/internal/handler/update_user_test.go).
- [User middleware](../../backend/internal/middleware/user.go) defines UserInfoLoader, LoadUser and CurrentUser; this small consumer interface differs from the otherwise concrete service dependencies.

## Data and constraints

| Artifact | Meaning and constraints |
| --- | --- |
| [User / UserInfo](../../backend/internal/model/user.go) | User is the auth response shape and excludes PasswordHash from JSON; UserInfo preserves nullable profile fields and includes avatar/selection |
| [users, migration 1](../../backend/migrations/000001_create_users.up.sql) | Unique username/email, required password hash/status, identity ID and update trigger; status strings are constants, not a database CHECK |
| [user_info, migration 4](../../backend/migrations/000004_create_user_info.up.sql) | Unique required user_id with cascade deletion; nullable names/avatar; favorite team FK uses SET NULL; update trigger |
| [selection FK, migration 10](../../backend/migrations/000010_create_tournaments.up.sql) | Nullable selected_tournament_id references tournaments with ON DELETE SET NULL |
| [roles](../../backend/migrations/000005_create_roles.up.sql), [permissions](../../backend/migrations/000006_create_permissions.up.sql) | Unique codes; roles has no updated_at column |
| [user_roles](../../backend/migrations/000007_create_user_roles.up.sql), [role_permissions](../../backend/migrations/000008_create_role_permissions.up.sql) | Composite primary keys, cascading parent references and reverse-lookup indexes |

UserRepository.CreateUser performs both account and profile inserts and must run inside the auth transaction callback. UpdateUser owns an independent account/profile transaction. FindUserByLogin is used before credential verification; LockUser obtains a shared account-row lock for session issuance. GetUserInfo never reads the password hash.

UpdateUser locks the account during email update and invalidates reset records tied to a changed email. An upload or non-null avatar URL adds a profile lock and checks for shared references before cleanup. The profile UPSERT preserves omitted fields and tournament selection. Read the updated snapshot before commit. Email conflicts take precedence over avatar URL validation.

UpdateSelectedTournament changes only an existing profile. A nil ID clears selection at repository level; zero affected rows return ErrNotFound. Uniqueness and named FK errors are mapped in userWriteError, including ErrTournamentNotFound for selection races. The HTTP selection endpoint does not expose nil/reset behavior.

### Roles and seeds

[AssignUserRole and RemoveUserRole](../../backend/internal/repository/user_roles.go) work with a pool or transaction. Assignment is idempotent on the user/role pair. Removing an absent assignment succeeds. Registration assigns participant without granting tournament membership. No role-management API exists.

[Users](../../backend/seeds/development/users.go), [profiles](../../backend/seeds/development/user_info.go) and [role assignments](../../backend/seeds/development/user_roles.go) share the [seed workflow](../../backend/seeds/README.md#accounts-and-roles). Reruns restore passwords and profile fields. Favorite IDs must exist. Explicit roles take precedence over automatic participant assignment. Existing assignments are preserved.

## Dependencies and limitations

[Teams](teams.md) supplies favorite references. [Tournament participants](tournaments.md#data-and-constraints) can prevent account deletion despite cascading profiles and sessions. Filesystem cleanup cannot be atomic with SQL.

## Verification

Use the [Go guide](../commands/topics/go.md#postgresql-test-prerequisites). From `backend/` run `go test -race -mod=readonly -count=1 ./internal/middleware ./internal/handler -run 'TestLoadUser|TestUserContextMissing|TestGetUserInfo|TestSelectTournament|TestUpdateUser'`.

- [Reads](../../backend/internal/handler/user_test.go) and [middleware](../../backend/internal/middleware/user_test.go) cover identity isolation, one load, nulls, ordered roles and same-token changes.
- [Updates](../../backend/internal/handler/update_user_test.go) cover authorization, rollback, concurrency, JPEG conversion and cleanup on known failures. They do not simulate process termination or ambiguous commits.
- For account or role creation check [auth rollback](auth.md#verification) and [seed tests](../../backend/seeds/test/users_postgres_test.go).
