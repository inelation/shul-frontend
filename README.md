shul-frontend
=============

**Nuxt 3 (Vue 3 + TypeScript) SPA** (`ssr: false`) for shul auctions. Pinia for state, Tailwind for styling, Firebase Auth on the client. Calls `shul-backend` via REST + SSE.

**Deeper docs**
- [`../CLAUDE.md`](../CLAUDE.md) — architecture, page map, composables, conventions.
- [`../shul-backend/AUCTION_STATUS.md`](../shul-backend/AUCTION_STATUS.md) — auction status flow (drives the bid-button enablement logic).

Run locally
-----------

Requirements: **Node 20+**, a running `shul-backend` on `localhost:9090`, Firebase Auth configured for `http://localhost:3000`.

```sh
npm install
cp .env.example .env   # or write .env by hand — see vars below
npm run dev
```

Default URL: `http://localhost:3000`. Nuxt's dev server binds to all interfaces by default; on the same LAN you can hit it from a phone at `http://<dev-machine-ip>:3000` — `useApi.ts` and `useSse.ts` rewrite a `localhost`/`127.0.0.1` `apiBase` to the current page hostname so the same backend works without per-device `.env` edits.

Env (`.env`)
------------

- `NUXT_PUBLIC_API_BASE` — e.g. `http://localhost:9090/api`.
- `NUXT_PUBLIC_FIREBASE_API_KEY`, `NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NUXT_PUBLIC_FIREBASE_PROJECT_ID`, `NUXT_PUBLIC_FIREBASE_APP_ID` — Firebase web SDK config from your Firebase project.

NPM scripts
-----------

- `npm run dev` — Nuxt dev server with HMR.
- `npm run build` — production build.
- `npm run preview` — preview the built bundle.
- `npm run typecheck` — `nuxt typecheck` (`vue-tsc`).
- `npm run lint` — ESLint.

Project map
-----------

- `pages/` — file-based routes.
  - Member: `/`, `/auctions/[id]`, `/my-bids`, `/profile`, `/m`, `/m/[minyanId]`, `/invite/[token]`.
  - Admin: `/admin`, `/admin/auctions/{index,[id]/{index,results,print}}`, `/admin/templates/{index,new,[id]}`, `/admin/members`, `/admin/analytics`, `/admin/audit`, `/admin/settings/{general,home,auction}`, `/admin/shul`, `/admin/platform/**`.
- `components/` — vanilla Vue + Tailwind (no PrimeVue despite the dep being declared). Key components: `LotRow`, `AuctionCard`, `MinyanSwitcher`, `InvitationsPanel`, `AdminSettingsTabs`, `AppHeader`, `AppSpinner`.
- `composables/`
  - **`useApi`** — typed REST client. Bearer-token + `X-Minyan-Id` header. `opts.minyanId` accepts a number or a `() => number | null` getter so admin pages can stay reactive to the minyan tab.
  - **`useAdminApi`** — wraps `useApi` with the active admin minyan getter. Use this on every page under `/admin/**` that targets a single minyan; admin tab switching narrows the request automatically.
  - **`useSse`** — Firebase ID token via `?access_token=` (refreshed on reconnect), localhost-→LAN host rewrite, exponential-backoff reconnect, `onOpen` resync hook for missed events.
  - **`useAuth`** — Firebase Auth wrapper (`currentUser`, `getIdToken`).
  - **`useAuthz`** — permission helper backed by the server-computed `me.permissions` / `me.shulPermissions` matrices.
  - **`useAuctionLabel`** — live countdown + status label for cards.
- `stores/` — Pinia. `session` (me payload, active minyanim, permission helpers) and `auction` (selected auction + lots, SSE-driven `applyLotUpdate`, `refreshLots`).
- `middleware/` — `admin.ts`, `platform.ts`, `shul.ts` route guards.
- `layouts/admin.vue` — admin shell with the `MinyanSwitcher` tab strip for multi-minyan admins.
- `i18n/locales/` — `en.json`, `he.json`, `ru.json` via `@nuxtjs/i18n`. **Practically English-only in current UI**; the locale files and config remain so re-enabling translations later is mechanical. Hebrew sections must stay RTL-aware (Tailwind `rtl:` variants, logical `ms-*` / `me-*`, never `ml-*` / `mr-*`).
- `server/` — Nuxt server routes only where SSR proxying or secret handling is needed; business logic stays in Spring.

Auth flow
---------

Sign in via Firebase (phone / Google). `useApi.authHeaders` mints a fresh ID token on each call and sets `Authorization: Bearer …` plus `X-Minyan-Id`. For SSE the token rides as `?access_token=` because `EventSource` can't set headers; the backend accepts both paths.

API types are hand-written in TS (next to the call site or in `stores/`). There is no OpenAPI-generated client — if a payload changes on the backend, update the type at the call site.

Tab-aware admin pages
---------------------

When you're admin/rabbi of more than one minyan, `layouts/admin.vue` shows a `MinyanSwitcher` tab strip. Clicking a tab updates `session.activeAdminMinyanId`; every page under `/admin/**` that targets one minyan should:

```ts
const session = useSessionStore()
const api = useAdminApi()
// For pages where data must be present at first paint (settings forms),
// block setup so the inputs render populated:
await load()
watch(() => session.effectiveAdminMinyanId, () => { void load() })
```

`useApi`'s default fallback when no `minyanId` arg is passed is `session.effectiveMinyanId` (member scope) — use that for member-facing pages, **`useAdminApi()`** for admin pages.

Production build
----------------

`npm run build` outputs a `.output/` bundle. Deploy as a Node app (`.output/server/index.mjs`) on any Node host, or as a static SPA by setting `nitro.preset = 'static'` and running `npm run generate`. CORS allowlist for the production backend must include the public origin(s).
