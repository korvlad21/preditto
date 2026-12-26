# Frontend architecture

Reviewed 2026-12-26 against source. Use [frontend setup and checks](../frontend/README.md#local-development-and-checks) for commands.

## Routing and state

[main.tsx](../frontend/src/main.tsx) initializes localization and mounts `BrowserRouter → ToastProvider → App`. [App.tsx](../frontend/src/App.tsx) wraps routes in [CurrentUserProvider](../frontend/src/auth/CurrentUserProvider.tsx).

| Layout | Access and behavior | Owner |
| --- | --- | --- |
| AuthLayout | [GuestOnly](../frontend/src/auth/GuestOnly.tsx) protects `/login` from signed-in users. [RequireAdmin](../frontend/src/auth/RequireAdmin.tsx) gates `/register`. `/forgot-password` is public. | [Auth](modules/auth.md#frontend) |
| [AppLayout](../frontend/src/components/AppLayout/AppLayout.tsx) | Public home at `/`. `/home` and unknown paths redirect there. | [Header](../frontend/src/components/AppHeader/AppHeader.tsx) and [user menu](../frontend/src/components/UserMenu/UserMenu.tsx) |
| AppLayout with [RequireAuth](../frontend/src/auth/RequireAuth.tsx) | Profile, editing and password change | [Users](modules/users.md#frontend-profile-editing) · [Auth](modules/auth.md#frontend) |
| Same guard | Tournament selection, prediction stages and editor | [Tournaments](modules/tournaments.md#frontend-selection) · [Predictions](modules/predictions.md#frontend-stage-selection) |

Use [useCurrentUser](../frontend/src/auth/currentUser.ts) for `loading`, `guest`, `ready` and `error`. The signed-in guard redirects guests with `state.from` and leaves loading and error states to the page. Reload after login or retry. Save profiles and update selection through the provider. Stale responses must never restore an earlier account. UI guards complement [server authorization](architecture.md#request-flow).

## API and sessions

- [client.ts](../frontend/src/api/client.ts) sends JSON or FormData to relative `/api` paths, unwraps [envelopes](../backend/docs/responses.md) and raises `ApiError` for unsuccessful responses. Network failures reject separately. Validate optional error details in the endpoint client. Keep transport types in [types](../frontend/src/types) and mapping in [api](../frontend/src/api).
- [tokens.ts](../frontend/src/api/tokens.ts) stores `preditto.auth` with access expiry in `localStorage` for Remember Me or `sessionStorage` otherwise. Rotation preserves this choice. Unavailable storage can leave a user signed out.
- Use [authPost and authPut](../frontend/src/api/session.ts) for protected calls. They refresh within 30 seconds of expiry and retry once on 401. Refresh is single-use. One in-flight promise per tab and a Web Lock where available serialize rotation. Recheck storage inside the lock to reuse a new pair. Refresh 4xx clears tokens, network and 5xx failures retain them. Logout shares the lock and clears local tokens even on failure.
- [user.ts](../frontend/src/api/user.ts) shares concurrent profile requests. Successful [team directory](modules/teams.md#frontend) requests are cached for the page lifetime.

## Shared UI and notifications

Check [components](../frontend/src/components), [pages](../frontend/src/pages) and callers before adding a component, hook or style. Reuse shared APIs and primitives. Keep component-specific CSS next to its TSX and prefix global selectors. [ui.css](../frontend/src/styles/ui.css) owns shared tokens and primitives, [auth.css](../frontend/src/styles/auth.css) owns auth layouts and [index.css](../frontend/src/index.css) includes `visually-hidden`.

[Header navigation](../frontend/src/components/AppHeader/AppHeader.css) switches to icons at 1120px and a fixed bottom bar at 640px. Preserve accessible names and the [layout's bottom clearance](../frontend/src/components/AppLayout/AppLayout.css) at narrow widths.

[ToastProvider](../frontend/src/components/Toast/ToastProvider.tsx) survives route changes. Pass keys to [useToast](../frontend/src/components/Toast/useToast.ts), e.g. `toast.success('register.success', { values: { login } })`. Three messages show at once in arrival order. Success/info default to 3 seconds and warning/error to 5. Hover or focus suspends dismissal and leaving restarts the timer. Use `duration: 0` for manual dismissal or `toast.dismiss(id)`. Keep field validation and retries inline. Prediction save failures use the [editor dialog](modules/predictions.md#frontend-stage-editor).

## Verification

Check affected consumers of shared code, including guest and signed-in navigation, expired sessions and failed requests where relevant. Verify keyboard access, narrow and wide layouts, and [both languages](modules/localization.md#verification). See [test selection](commands/index.md).
