# Frontend Deployment — Firebase Hosting

The Nuxt app ships as a static SPA (`ssr: false` in `nuxt.config.ts`) and
deploys to Firebase Hosting on the existing `aliyah-action` Firebase
project (same project that backs Firebase Auth).

Production URL: **https://shul.levisoft.com**
Default Firebase URLs (always available): `https://aliyah-action.web.app`,
`https://aliyah-action.firebaseapp.com`.

## One-time setup

```bash
npm install -g firebase-tools
firebase login
firebase use aliyah-action       # confirms .firebaserc is correct
```

## Build + deploy

```bash
cd shul-frontend

# 1. Build env. NUXT_PUBLIC_API_BASE points the SPA at the Hetzner backend.
export NUXT_PUBLIC_API_BASE="https://api.shul.levisoft.com/api"
export NUXT_PUBLIC_FIREBASE_API_KEY="..."
export NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN="aliyah-action.firebaseapp.com"
export NUXT_PUBLIC_FIREBASE_PROJECT_ID="aliyah-action"
export NUXT_PUBLIC_FIREBASE_APP_ID="..."

# 2. Generate the static bundle into .output/public/
npm run generate

# 3. Ship to Firebase Hosting
firebase deploy --only hosting
```

`firebase.json` is preconfigured to:
- Serve the Nuxt static output from `.output/public/`.
- Rewrite all unknown paths to `/index.html` (SPA fallback).
- Cache hashed assets (`/_nuxt/*`, JS/CSS/woff2) for 1 year, immutable.
- Disable cache on `/index.html` so new deploys are picked up immediately.
- Set CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, etc. at the host
  level (since static hosting bypasses Nuxt's runtime header injection).

Preview the bundle locally before shipping:

```bash
firebase emulators:start --only hosting
# opens at http://localhost:5000
```

## Custom domain (`shul.levisoft.com`)

Done once, in two places.

### Firebase Console
1. **Hosting → Add custom domain** → `shul.levisoft.com`.
2. Firebase shows two values:
   - A **TXT record** (for ownership verification, name = `_acme-challenge.shul` or similar).
   - **Two A records** with Firebase's hosting IPs (typically two `151.101.x.x` addresses).
3. Leave the dialog open while you go to GoDaddy.

### GoDaddy DNS
In **Manage DNS for `levisoft.com`**, add the records Firebase printed:

| Type | Name | Value | TTL |
|---|---|---|---|
| **TXT** | `_acme-challenge.shul` (or whatever Firebase showed) | the verification string from Firebase | 600 |
| **A** | `shul` | first Firebase IP | 600 |
| **A** | `shul` | second Firebase IP | 600 |

GoDaddy expects the **Name** column to be the prefix only (i.e. type
`shul`, not `shul.levisoft.com`).

### Back in Firebase Console
Click **Verify** in the Firebase dialog. Once verified, Firebase
provisions a Let's Encrypt cert in ~15 min. The site is then live at
`https://shul.levisoft.com`.

## Firebase Auth authorized domains

Firebase Auth blocks sign-in attempts from any domain not on its
authorized list. After the custom domain is live:

1. Firebase Console → **Authentication → Settings → Authorized domains**.
2. Add `shul.levisoft.com`.

The auto-provisioned `aliyah-action.web.app` and
`aliyah-action.firebaseapp.com` are already on the list. For local dev
you'll also want `localhost` and `127.0.0.1` (see `FIREBASE_SETUP.md`).

## Backend CORS

The Spring Boot backend reads its CORS allowlist from
`SECURITY_CORS_ALLOWED_ORIGINS` (comma-separated). For prod that should
include the frontend origin and the Firebase auto-domains:

```
SECURITY_CORS_ALLOWED_ORIGINS=https://shul.levisoft.com,https://aliyah-action.web.app,https://aliyah-action.firebaseapp.com
```

The infra terraform already wires this into the compose env from the
`security_cors_allowed_origins` variable in
`infra/terraform/envs/prod/terraform.tfvars`.

## Rollback

Firebase Hosting keeps every deploy. To roll back:

```bash
firebase hosting:releases:list
firebase hosting:rollback           # rolls to the previous release
```

Or pin a specific release in the Firebase Console under
**Hosting → Release history → ⋮ → Rollback**.
