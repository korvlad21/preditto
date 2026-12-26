# Preditto frontend

React, TypeScript and Vite. See the [frontend map](../AI_LEARN/frontend.md) for routing, shared state, the API client, reusable UI and notifications. See [feature owners](../AI_LEARN/modules/index.md) for behavior and [project setup](../README.md#development-with-docker-compose) for Compose.

## Local development and checks

From `frontend/`, use Node/npm compatible with [package.json](package.json) and the lockfile. The repository's container toolchain is defined in [DockerFile](DockerFile). Bind mounts from Windows hosts do not deliver file events into the container and file-watch polling is not configured, so the Compose dev server may keep serving stale modules after edits; restart the frontend container (`docker compose restart frontend`) to pick them up.

```sh
npm ci
npm run dev
```

Defined scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server |
| `npm run build` | TypeScript project build followed by Vite production build into dist |
| `npm run lint` | Existing ESLint configuration |
| `npm run preview` | Preview the built output locally |

Run `node --test tests/*.test.mjs` to check dictionary parity, stage cards, prediction windows and match list rendering. The component tests use Vite in middleware mode with `ws: false` because disabling HMR alone still starts a WebSocket listener. Validate UI changes in the browser as well as with relevant build/lint checks. Project-wide Compose setup is in the [root README](../README.md).

## Assets and API integration

[vite.config.ts](vite.config.ts) sets publicDir to `images`. Files under `images/logos/teams` are served as `/logos/teams/<slug>.svg`, and copied to that public path in the build. Use the [logo inventory](../docs/assets/team-logos.md) for provenance and maintenance; no duplicate asset list is needed here.

User avatars written by the backend to `images/users` are served as
`/users/<uuid>.jpg`. Compose shares this directory with the backend. During development,
a Vite alias lets the static file middleware serve a newly uploaded JPEG before
the public directory watcher indexes it. Without this fallback the first image
request could return the SPA HTML. Repeated replacements were checked in the
browser with the first response served as JPEG. Production
must preserve and serve the upload directory independently of the static build;
see the [upload contract](../backend/docs/user.md#upload-an-avatar).

The Vite development server proxies `/api` requests to the Go backend, preserving
the path (including `/api`), query, method, body and Authorization header. Use
relative URLs with the [shared request helpers](../AI_LEARN/frontend.md#api-and-sessions).
For example, [getUserInfo](src/api/user.ts) uses `/api/user/get_user_info`.
The proxy forwards headers. The client handles token storage and refresh.

Local `npm run dev` uses `http://localhost:8080` by default. Override it with
`API_PROXY_TARGET` in the process environment or `frontend/.env.local`.
Compose supplies `API_PROXY_TARGET=http://backend:8080`, using the backend
service name inside the Docker network. This variable is read only by the Vite
configuration and is not exposed as a `VITE_*` browser variable. Restart the dev
server after environment changes; recreate the frontend container when changing
its Compose environment.

These same-origin browser requests do not require backend CORS. Direct browser
requests to a separate backend origin still do. The proxy is enabled only for
the development server, not builds or `vite preview`. Production hosting must
route `/api/...` to Go separately, for example through Nginx on the same domain.
