# Charge Finder — Master Improvement Roadmap

> **Status:** living document. This is the durable record of the 2026-08-09 cross-repo audit
> and the phased plan derived from it. If a session is lost, start here.
>
> **Full audit report:** https://claude.ai/code/artifact/d5419e84-a3bb-420b-aba3-5717d42cde61
> **Supersedes:** `Project_Pribadi/CHARGE_FINDER_AUDIT_AND_ROADMAP.md` (2026-06-27) — do not cite it.

**Scope:** two repos, worked on together.

| | Path | Stack |
|---|---|---|
| Frontend | `Project_Pribadi/Charge_Finder_Frontend` | React 19, Vite 7, TS, MUI 7, Redux Toolkit, react-router 7, Leaflet + supercluster, i18next (en/id), react-hook-form + zod, Vitest. Vercel. |
| Backend | `Project_Pribadi/Charge_Finder_Backend` | Express 5, Mongoose 9/MongoDB, Redis (connect-redis sessions), `ws`, express-validator + zod, multer, pino, Jest. Docker. |

Per-phase execution plans live beside this file as
`docs/superpowers/plans/YYYY-MM-DD-phase-N-<name>.md`.

---

## Baseline as of 2026-08-11

Verified by running both suites, not assumed:

- Frontend: `tsc --noEmit` clean · **1230 tests / 159 files pass**
- Backend: `tsc --noEmit` clean · **723 tests / 49 suites pass**

**Any phase is done only when both suites are still green.** That is the regression gate.

### Git state at plan time — read before touching anything

- Both repos are on branch `feat/pwa-offline-support`. Frontend is 33 commits ahead of `main`,
  backend 3.
- **The backend working tree is dirty and has been since 2026-07-16.** Untracked:
  `src/services/payment/pricing.ts`, `src/services/payment/__tests__/`,
  `src/controllers/station/charging/quote-ticket.ts`. Modified: `station-controllers.ts`,
  `station/station-charging.ts`, `station/charging/update-progress.ts`, `routes/station-routes.ts`
  and two test files.
- That uncommitted work **is** the quote engine the audit describes as "built but unreachable".
  It must be committed or stashed deliberately — never clobbered — before Phase 0 edits the same
  files. `update-progress.ts` and `station-routes.ts` are touched by both.

---

## The three findings that should drive prioritisation

1. **The app is not capacity-constrained.** Recomputed peak at 100k registered users is
   **~26 RPS / ~225 concurrent**. Sharding, read replicas and API CDN caching are three orders of
   magnitude premature. What actually hurts is head-of-line blocking on one event loop, plus bugs
   that worsen with *uptime* rather than load.
2. **Three finished backends have no UI**: the whole reservation subsystem, the quote engine, and
   the damage-report pipeline. Shipping those is worth more per day than any new feature.
3. **Production is currently non-functional and, once fixed, exploitable.** `SameSite=Lax` on a
   cross-site deployment means no authenticated request ever carries its cookie; the fix for that
   is what arms the WebSocket CSWSH hole. They ship together or not at all.

---

## Audit inventory

66 verified defects (1 critical, 11 high, 26 medium, 28 low) · 61 scaling bottlenecks ·
63 UI/UX findings. Full detail with `path:line`, evidence and failure scenario is in the artifact.

### Root-cause themes — fix these, not the individual leaves

| Theme | Root cause | Findings |
|---|---|---|
| T1 Cookie transport not built for cross-site topology | `SameSite=Lax`; fixing it arms CSWSH + CSRF; no session revocation exists at all | 5 |
| T2 `availablePorts` has no owner | client-writable, no `min`/`max`/`<= ports` invariant, unbounded release. **Structural fix: derive from `count(ChargingTicket{portReserved:true})`, stop storing-and-mutating.** | 5 |
| T3 ChargingTicket state machine has no guard rails | `complete-charging` accepts `NOT_STARTED`; `start-charging` accepts `IN_PROGRESS`; `request-ticket` has no dedupe. All one-line filters. | 4 |
| T4 Two vocabularies for one enum | `toChargingStatus` can't parse `IN_PROGRESS`; admin sends a `status` field with no schema; `add-vehicle` returns `_id` where siblings return `id` | 4 |
| T5 Whole-object replacement discards server state | station `pricing` and `connectors` replaced wholesale from a stale form snapshot | 2 |
| T6 Service worker treats every 200 as cacheable | `Cache-Control: private` `/stations` cached and cross-served; HTML cached under image URLs; unbounded asset cache | 4 |
| T7 One-shot effects latched by a premature key | `FitBounds` eaten by the Jakarta fallback; `FocusStation` refuses a repeat id; `chargingVehicleIdRef` lost on remount | 5 |
| T8 Unmemoized object literals re-fire `setView` | `TripMap`, `useStationLocationField`, `MainPage` — maps can't be panned | 3 |
| T9 Transaction resources leaked on the error path | `deleteUser`, `addNewVehicle`, `deleteVehicle` never `abortTransaction()`/`endSession()` | 3 |

---

## Phases

Ordered by dependency, not preference. Each phase ends green on both suites.

### Phase 0 — Stop shipping what's broken or dishonest · ~1 week

Contains all seven P0s. Nothing here is a feature; it is removing claims the product cannot back.

**The seven P0s**

| # | Where | Defect |
|---|---|---|
| 1 | BE `src/session/session.ts:21` | `SameSite=Lax` on a cross-site deploy → every authed request and the charging WS 401s. Needs backend HTTPS first, because `SameSite=None` requires `Secure`. |
| 2 | BE `src/realtime/charging-progress.ts:338` | WS upgrade does no `Origin` check and bypasses the allowlist *and* rate limiter (registered at `app.ts:68`, two lines before the CORS middleware). **Must ship in the same change as #1.** |
| 3 | FE `src/components/Map/MapCanvas.tsx:84` | `boundsFromStations([])` returns *finite* Jakarta bounds, so `didFitRef` latches on the first empty render → map never centres on the user. |
| 4 | FE `stationFormUtils.ts:139` + BE `station-admin.ts:192` | Admin edit silently deletes `fastPerKwh`/`ultraFastPerKwh`; FAST/ULTRA sessions then bill at base rate. Money bug. |
| 5 | FE `stationFormUtils.ts:147` + BE `station-routes.ts:42,76` | `notes: null` → `.optional()` only skips `undefined` → every station create/edit with empty Notes 422s. |
| 6 | BE `src/middleware/rateLimit.ts:22,29` | Bucket key from leftmost `X-Forwarded-For` (caller-controlled) → login/signup brute force unlimited. **`rateLimit.test.ts:231` currently pins the buggy behaviour and must change too.** |
| 7 | BE `complete-charging.ts:43` | No `chargingStatus` filter → anyone forges a `COMPLETED` history row and bypasses the review gate. Correct guard already exists at `update-progress.ts:57-62`. |

**Also in Phase 0**

- Clamp `limit` on `GET /api/stations` (`station-read.ts:220,260`) — closes an unauthenticated Redis
  fill that logs out every user while the rate limiter fails open.
- Redis hardening: `maxmemory` + `allkeys-lru`, AOF + volume, drop the host port bind, add auth.
- TOCTOU timer leak (`charging-progress.ts:191`) — claim the map slot synchronously before the first
  `await`. Sorted by uptime, not load; this is what actually kills the box.
- `bcryptjs` → `@node-rs/bcrypt` (format-compatible, off-loop); `rolling: true` on the session.
- `compression()` + `$project` on the geo pipeline.
- Wall-clock budget (~150 ms) inside the trip-planner search.
- Delete `defaultPassword="demo123"` and the `demo@chargefinder.com` default (`Login/index.tsx:27,92`).
- Honest copy for "Forgot password?"; collapse the three fake payment methods to one honest option;
  remove the Report button **or** commit to shipping it in Phase 3.
- `stationsLoading` + skeletons; split loading / empty / error / filtered-out.
- Set `VITE_MAPTILER_KEY` in production — the dev-only OSM fallback is currently live.
- Reduce `index.css` to a reset (drop `#242424` and `font-synthesis: none`).
- Index `{user:1, endedAt:-1}` on ChargingHistory; `Cache-Control: immutable` for `/assets/*`.

**Unlocks:** the app stops lying to users; ~50–77% of one core stops going to login; uptime stops
degrading monotonically; the one-laptop Redis kill switch closes.

---

### Phase 1 — Survive a restart and a bad network · ~1–2 weeks

- SIGTERM/SIGINT handler: drain, close WS with 1012, close Mongo/Redis. **No `process.on` exists
  anywhere in backend `src/` today.**
- Boot-time rehydration + periodic sweeper for `IN_PROGRESS` tickets — this is what releases leaked
  physical ports. Needs index `{chargingStatus:1, startedAt:1}`.
- Frontend WS reconnect with exponential backoff + full jitter; reconcile via `/active-ticket` on
  reopen. Today `onerror` closes and gives up, and there is **no `onclose` handler at all**.
- `/ready` probe (Mongo + Redis + draining flag), distinct from `/health`.
- Seeders off the boot path behind `RUN_MIGRATIONS`; unique index `{name, address}` on Station.
- Split Redis into `session` / `cache` / `limiter` clients via `.duplicate()`; make the limiter
  **fail closed** on auth routes.
- Normalise the rate-limit route key to the Express route pattern (not the concrete URL with ObjectIds).
- Coarsen the geo cache to 2 decimals + bucket `radiusKm`; make `setCachedJson` fire-and-forget.
- Route `fetchStationSnapshot` through the by-id cache; move the battery-drain `bulkWrite` off the GET path.
- Real `User.status`, enforced in `authMiddleware` (kills the live Redis session) — makes the
  currently-decorative suspend toggle real.
- Paginate `getUsers` and the no-location station branch; add `.lean()`.
- `pino-http` + request IDs + `prom-client` `/metrics`; alert on orphaned `IN_PROGRESS` tickets.

**Unlocks:** deploys stop stranding paid sessions and leaking connector capacity. The system becomes
observable — a prerequisite for trusting any capacity number.

---

### Phase 2 — Ship the flows that already exist · ~2–3 weeks

- **Reservations UI** — consumes `routes/reservation-routes.ts` unchanged.
  **Blocking design decision:** there is no link between `Reservation` and port accounting, no
  `NO_SHOW` state (`models/reservation.ts:9`), and no sweeper, so a walk-up driver can take a
  reserved port. Either hold the port at window start, or say plainly in the UI that a reservation
  is not a guarantee. Do not ship ambiguity.
- **Forward geocoding** behind a backend proxy + Redis cache (public Nominatim will rate-limit at
  this DAU); Autocomplete replaces the four raw decimal coordinate inputs in `TripForm.tsx:155-192`.
- Wire the map search box to recentre + refetch instead of substring-filtering loaded results.
- Freeze the quote: persist `amountIdr`/`pricePerKwhIdr`/`quotedAt` on the ticket; frontend calls
  `/quote`. **Builds on the uncommitted 2026-07-16 work — reconcile that first.**
- Filters + selection + viewport into `useSearchParams` — the comment at `MainPage/index.tsx:48`
  already says to do this. Fixes back-nav, deep links, sharing.
- Mobile: sticky bottom action bar on StationDetail; Actions/Pricing above the fold; drop the
  placeholder gradient photos.
- Fix the FAB/card z-index collision; make the location button actually `setView`.
- `Intl.NumberFormat` for currency and distance; `statusLabel` → `common:status.*`.
- Persistent nav (bottom bar on mobile) so Profile/Trip are reachable off the map.
- Keyboard access: `StationCard` → `CardActionArea`; list → `<ul>/<li>`; `<main>` + skip link + one
  `<h1>` per page. The station list is currently **not keyboard-reachable at all**.
- Virtualise the station list; `manualChunks`; lazy locale namespaces.

---

### Phase 3 — Earn trust in the data · ~3–4 weeks

The competitive moat. `availablePorts` only moves when someone charges *through this app*, so for
any station with other traffic the availability number is fiction.

- `StationCheckIn` model + endpoint + recency-decayed trust score, denormalised onto Station beside
  `ratingAverage`, invalidating `stationByIdKey` on change. Wire `ReportDialog` into it (today
  `submitReport` is `// Canvas-safe demo: just close and reset.`). Gate on proximity and
  one-per-user-per-window. **Ship the confidence band from day one** — a score from two check-ins is
  worse than no score.
- Session receipt: replace the bare "Done" with kWh, cost, ticket id, duration, links to history and
  the review form. Persist `deliveredKwh` server-side — today it exists only in the browser.
- Web Push (VAPID + handlers in the existing hand-rolled `public/sw.js`) so notify-at-% fires with
  the tab closed — the only scenario it exists for. Note the iOS install-to-home-screen constraint.
- Denormalise the review star distribution onto Station.
- Marker contrast + a redundant non-colour channel (shape) for status; marker size for power tier.
- `prefers-reduced-motion`; `aria-live` on charging progress; `aria-labelledby` on all 7 dialogs.

---

### Phase 4 — Money and range intelligence · GATED

**Do not start until the station-ownership question is answered.** If Charge Finder does not own the
stations, taking money makes it a payment facilitator with settlement, refund and BI licensing
obligations. That is a legal decision, not an engineering one.

Hard engineering prerequisite: Phase 1's boot-time timer restore must exist first — taking money
before that sweeper exists means a restart strands a paid session.

- Midtrans QRIS/GoPay/VA; webhook signature + amount verification against the frozen `amountIdr`;
  `PaymentIntent` with idempotent `orderId`; append-only `SessionLedger` inside the existing finalize
  transaction; narrow `startCharging` from `$in:["REQUESTED","PAID"]` to `"PAID"`.
- Refund / short-delivery settlement — `cancelCharging` already computes the figure and discards it.
- Rescue mode: range-aware radius from `deriveRangeKm` + live battery, ranked by arrivability, with a
  manual "set my %" input (battery state is only ever updated by this app's own sessions).
- Price badge + cheapest-first sort + price ceiling filter — pure frontend over data already on the wire.
- Trip planner v2: road distances (haversine stays as the candidate prefilter — a routing call per
  candidate × FANOUT 5 × MAX_NODES 4000 is a cost explosion); efficiency learned from `ChargingHistory`
  instead of the fixed `EFFICIENCY_KWH_PER_100KM: 18`.

---

### Phase 5 — Horizontal scale · only when metrics demand it

You cannot run a second replica today: `subscribers` and `chargingTimers`
(`charging-progress.ts:19-20`) are process-local Maps, so at N replicas `(N-1)/N` of all
"charging complete" and "target reached" events are silently dropped. Uploads on the container
filesystem 404 across replicas and vanish each deploy.

Order matters: (1) Redis pub/sub fan-out on a dedicated client; (2) replace per-process `setInterval`
with a DB-claimed sweeper (`findOneAndUpdate` on `nextTickAt`) — one mechanism fixes double-fire
*and* deploy-orphaning, with no new broker; (3) S3 + CloudFront for uploads; (4) only then, replicas
behind an LB.

Run this for **availability**, not throughput. At 26 RPS you do not need it.

---

## Explicitly out of scope

Cut during synthesis as premature or low-value. Recorded so they don't get re-proposed:

- Sharding, shard-key selection, read preferences, `maxStalenessSeconds`.
- 20k-socket sizing, heap/`ulimit` tuning — built on a fabricated concurrency target.
- CDN edge caching for `/api/stations` at 3.1 RPS.
- Full design-system migration, dark mode, icon-family standardisation — ~90 files of churn with no
  user-facing outcome. Only the subset that matters survives (starter CSS, marker contrast).
- Third-locale plumbing; no third locale is planned.
- Fleet accounts, operator payouts, take-rate engine, promo engine, utilization data products — all
  downstream of a station-ownership model and a payment ledger that do not exist.
- OBD/BLE live state-of-charge; virtual queue; recurring reservations.
- Two-wheeler + battery swap: **highest ceiling on the list**, but XL, and blocked on partnership
  data (pack inventory isn't public from Electrum or Honda MPP). Revisit after Phase 3 gives real
  crowd-reporting volume.

---

## Change log

| Date | Change |
|---|---|
| 2026-08-11 | Roadmap created from the 2026-08-09 audit. |
