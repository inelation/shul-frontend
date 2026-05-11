shul-frontend
==============

Alpine.js + Tailwind static frontend with Firebase Auth. Talks to `shul-backend` via REST + SSE.

**Documentation:**
- [Auction Status System](../shul-backend/AUCTION_STATUS.md) - How auction statuses work and affect the UI

Run locally
- Serve `public/` (e.g., `npx serve public`).
- Configure in `public/app.js`:
  - `API_BASE` → backend URL (e.g., `http://localhost:8080/api`)
  - `AUCTION_ID_BY_DAY` → map `day1`/`day2` to actual auction IDs from the DB
- Ensure Firebase Auth is configured for your local origin; sign in with phone/Google.

User flow (Phase 1)
- Login → loads selected auction and lots via REST
- Place bid → POST `/api/bids` with Firebase ID token
- Realtime → listens to SSE `/api/auctions/{id}/stream` for `lot_update`

Next tasks (frontend)
- Replace temporary `AUCTION_ID_BY_DAY` with calendar-driven selection once Phase 2 lands
- Add simple profile/my-bids views (optional)
- Admin UI (Phase 2+): templates, schedule, invites, reports
