# Phase 1 — Survive a restart and a bad network

> Parent roadmap: `2026-08-11-charge-finder-roadmap.md` · Predecessor: `2026-08-11-phase-0-critical.md`

**Goal:** stop every deploy from stranding paid sessions and leaking physical connector capacity,
stop every 4G blip from silently freezing live charging, and make the system observable enough to
trust any of it.

**Architecture:** the through-line is that state currently lives only in one process's memory and
only for as long as that process runs. Phase 1 does not move it out (that is Phase 5) — it makes the
database the recoverable source of truth on boot, and makes the client recover on its own.

## Global Constraints

- **Both suites stay green.** Backend `npx jest --ci --runInBand` = 52 suites / **747** tests.
  Frontend `npx vitest run` = 159 files / **1242** tests. Both `tsc --noEmit` clean.
- **Branch:** `fix/phase-1-resilience` in both repos, from `fix/phase-0-critical`.
- Commit per task. Never `git push` — not requested.
- Never weaken a test to make it pass; invert it deliberately and say so in the commit body.

---

## Carried over from Phase 0

Recorded so they are not lost:

- **T11 — re-focus an already-selected station** (`MapCanvas.tsx:112-131`). `FocusStation`
  early-returns on an unchanged `selectedId`, so re-clicking the same sidebar row after panning does
  nothing. Needs a monotonic focus token `{id, n}` threaded from `MainPage` — more invasive than a
  local fix, and only a LOW-severity annoyance. **Deferred, not dropped.**
- **Frontend hygiene from T15** — reduce `index.css` to a reset (it is still the Vite starter, with
  `background-color:#242424` causing a dark flash before React mounts and `font-synthesis:none`), and
  `Cache-Control: immutable` for `/assets/*` in `vercel.json`. **Folded into Task 9 below.**
- The **backend** half of T15 (compression, geo `$project`, ChargingHistory index, Redis limits in
  compose, trip-planner wall-clock budget) belongs to this phase's files and themes and is folded
  into Tasks 6–8.

---

## Progress

Updated 2026-08-11. Branch `fix/phase-1-resilience` in both repos.

| Task | Status | Commit |
|---|---|---|
| 1 Stranded-ticket reconciliation | ✅ done | `9abc057` (BE) |
| 2 Graceful shutdown | ✅ done | `c1ea38d` (BE) |
| 4 `/ready` probe | ✅ done | `c1ea38d` (BE, shipped with 2 — shares the draining flag) |
| 3 Frontend WS reconnect | ✅ done | `97ed954` (FE) |
| 5 Split Redis clients + fail limiter closed | ✅ done | `252e166` (BE) |
| 6 Seeders off the boot path | ✅ done | `5861559` (BE) |
| 7 Real `User.status` | ✅ done | `99e8c26` (BE) |
| 8 Cache/payload/index tuning | ✅ done | `f186e04` (BE) |
| 9 Pagination, observability, FE hygiene | ✅ done | `80f4853` (BE) + `547780d` (FE) |

**Phase 1 complete.**

Backend: **56 suites / 783 tests**, `tsc` clean (phase start: 52 / 747).
Frontend: **159 files / 1244 tests**, `tsc` clean, `vite build` succeeds (phase start: 1242).

### Still carried forward

- **T11** — re-focus an already-selected station (`MapCanvas.tsx:112-131`). Needs a monotonic
  focus token threaded from `MainPage`. LOW severity, deferred again rather than dropped.
- **Admin user list has no paging UI.** The API is now bounded and returns `total`, but the
  frontend still requests one page and shows it as if it were everything. Add "showing N of M"
  plus paging controls before the user count passes 100.

### Deployment prerequisites accumulated across Phases 0–1

1. **TLS in front of the backend** — `SameSite=None` is inert without it, so `d9277f4` does
   not take effect until this is done.
2. **`trust proxy` = the real proxy hop count** (`app.ts`, currently `1`). Too high and `req.ip`
   becomes spoofable again.
3. **`CORS_ORIGINS`** must list the real production origin; localhost is no longer trusted in
   production.
4. **`VITE_MAPTILER_KEY`** in Vercel — the dev-only public-OSM fallback is live today.
5. **`REDIS_PASSWORD`** is now required by `docker-compose.prod.yml`.
6. **`METRICS_TOKEN`** — without it `/metrics` 404s in production.
7. **`RUN_MIGRATIONS=true` for the first deploy only**, then off.
8. **Check for duplicate stations before deploying** — the new unique `{name, address}` index
   cannot build over existing duplicates.

---

## Task order

| # | Task | Why here |
|---|---|---|
| 1 | Stranded-ticket reconciliation on boot + sweeper | The port leak. Highest value in the phase. |
| 2 | Graceful shutdown (SIGTERM/SIGINT) | Every deploy currently hard-kills sockets and transactions |
| 3 | Frontend WebSocket reconnect | Every network handoff currently freezes progress silently |
| 4 | `/ready` probe distinct from `/health` | Prerequisite for a load balancer doing anything sane |
| 5 | Split Redis clients + fail the limiter closed | One connection is a SPOF for auth, cache and limits |
| 6 | Seeders off the boot path + Station unique index | Boot cost and duplicate-station races |
| 7 | Real `User.status`, enforced | Suspension is currently decorative |
| 8 | Geo cache + payload + index tuning | Folded T15 backend items |
| 9 | Pagination, observability, frontend hygiene | Folded T15 frontend items + `pino-http`/metrics |

---

## Task 1: Stranded-ticket reconciliation

**The defect.** `chargingTimers` is an in-process `Map`. A restart, redeploy or crash loses every
timer, so an `IN_PROGRESS` ticket is never finalized: its reserved connector port is never released
(`persistence.ts:185` only releases inside `finalizeChargingTicket`), the user's vehicle stays
`CHARGING`, and no history row is written. Nothing scans for these on boot — `ensureChargingProgressTimer`
is only ever called from a request or a WebSocket connect, so a user who never revisits that station
page leaves the port pinned forever. A connector pinned at 0 locks out *every* user.

**Files:** create `src/startup/reconcile-charging.ts`; modify `src/app.ts`,
`src/models/charging-ticket.ts` (index), `src/realtime/charging-progress.ts` (reuse
`ensureChargingProgressTimer`).

- [ ] Failing test: given an `IN_PROGRESS` ticket whose `startedAt` implies ≥100% progress,
      reconciliation finalizes it (history written, port released); given one still mid-session, it
      re-arms a timer instead.
- [ ] Failing test: a ticket `IN_PROGRESS` for longer than the staleness ceiling is finalized even if
      its computed progress is < 100 (a session whose duration cannot be resolved must not pin a port
      forever).
- [ ] Add index `{ chargingStatus: 1, startedAt: 1 }`.
- [ ] Implement `reconcileChargingTickets()`; call it after Mongo+Redis connect, before `listen`.
- [ ] Add a periodic sweeper on the same function so a ticket stranded *during* uptime is also caught.
- [ ] Commit `fix(charging): reconcile stranded IN_PROGRESS tickets on boot and on a sweep`.

**Multi-replica note:** with N replicas every instance would run this. That is safe but wasteful —
`finalizeChargingTicket` deletes by `_id`, so only one wins. A Redis lease belongs to Phase 5, not here.

---

## Task 2: Graceful shutdown

**The defect.** `grep "process.on" src/` outside tests returns nothing. On SIGTERM the process dies
mid-transaction, mid-WebSocket, mid-tick.

**Files:** `src/app.ts`.

- [ ] Failing test: the shutdown handler closes the HTTP server, closes WS clients with code 1012
      (Service Restart), and disconnects Mongo and Redis, and is idempotent under a double signal.
- [ ] Implement, with a hard-exit timeout so a hung connection cannot block the deploy forever.
- [ ] Export the WS server / a `closeChargingProgressSockets()` from `charging-progress.ts` so
      shutdown can reach the sockets.
- [ ] Commit `feat(ops): drain HTTP, WebSockets, Mongo and Redis on SIGTERM`.

---

## Task 3: Frontend WebSocket reconnect

**The defect.** `StationDetail/index.tsx` has `onerror` but **no `onclose`**. A tab suspension, a
4G→Wi-Fi handoff, or a backend redeploy leaves the socket dead with the UI still showing the last
progress value as if it were live.

**Files:** `src/pages/StationDetail/index.tsx` (or a new `useChargingSocket` hook if it stays clean).

- [ ] Failing test: on socket close the hook retries with backoff; retries stop on unmount; a
      successful reopen reconciles via `/active-ticket` rather than trusting stale local state.
- [ ] Full jitter on the backoff — synchronized reconnects after a redeploy are a thundering herd.
- [ ] Surface a "reconnecting…" state so frozen progress is never presented as live.
- [ ] Commit `fix(charging): reconnect the progress socket with backoff and reconcile on reopen`.

---

## Task 4: `/ready` probe

`/health` (`app.ts:114`) answers 200 as soon as Express is up — before Mongo or Redis connect, and
while draining. A load balancer cannot distinguish booting from healthy.

- [ ] Failing test: `/ready` is 503 while Mongo or Redis is disconnected, or once draining has begun;
      200 otherwise. `/health` stays a pure liveness check.
- [ ] Commit `feat(ops): add a readiness probe separate from liveness`.

---

## Task 5: Split Redis clients, fail the limiter closed

One `redisClient` carries sessions, the station cache and the rate limiter. A slow cache write is
head-of-line blocking in front of authentication, and `rateLimit.ts:54` returns `next()` when Redis is
down — protection vanishes exactly when the system is least healthy.

- [ ] Failing test: the limiter rejects (or at minimum does not silently pass) on auth routes when
      Redis is unavailable, while non-auth routes stay permissive.
- [ ] `.duplicate()` clients for `cache` and `limiter`; sessions keep the primary.
- [ ] Commit `fix(ops): isolate Redis clients and fail the limiter closed on auth routes`.

---

## Task 6: Seeders off the boot path

`ensureStationsSeeded` is a read-then-`insertMany` with no unique key, run by every replica on every
boot (`app.ts:145-148`), blocking `listen`.

- [ ] Unique index on `{ name: 1, address: 1 }`; `insertMany` already `ordered: false`, so make the
      duplicate-key error non-fatal rather than logged as a failure.
- [ ] Gate all three seeders behind `RUN_MIGRATIONS` (default off in production).
- [ ] Commit `fix(startup): make seeding idempotent and keep it off the boot path`.

---

## Task 7: Real `User.status`

Admin suspend/activate PATCHes a `status` field the controller never reads and the schema does not
have — a moderation control that always no-ops (`useUserManagement.ts:77`, `admin-controllers.ts:137`).

- [ ] Failing tests: schema accepts `active|suspended`; `authMiddleware` rejects a suspended user's
      live session; the admin PATCH actually persists.
- [ ] Frontend: surface the real state rather than an optimistic chip that snaps back.
- [ ] Commit `feat(admin): make user suspension real and enforced`.

---

## Task 8: Cache, payload and index tuning *(folded T15 backend)*

- [ ] Coarsen `stationGeoKey` to 2 decimals + bucket `radiusKm` (measured hit rate ≈ 0 at 3 decimals /
      30s TTL); make `setCachedJson` fire-and-forget so a cache write is never on the response path.
- [ ] `$project` the geo pipeline down to what the map and list actually read (~65% of the payload is
      unused, much of it CSS gradient strings).
- [ ] `compression()` middleware.
- [ ] Index `{ user: 1, endedAt: -1 }` on ChargingHistory — the query sorts on `endedAt` while the only
      index is on `createdAt`.
- [ ] Wall-clock budget (~150 ms) inside `trip-planner-service.ts` `search()` — measured 819 ms at
      1,000 candidates, 1,581 ms at 2,000, and `fetchCorridorStations` can reach 2,000.
- [ ] Redis `maxmemory` + `allkeys-lru`, AOF + a volume, drop the `6379` host bind, add auth in
      `docker-compose*.yml`.
- [ ] Commit `perf(api): bound the geo cache, project the payload, and index history reads`.

---

## Task 9: Pagination, observability, frontend hygiene

- [ ] Paginate `getUsers` (`admin-controllers.ts:25` loads all users with embedded arrays) and the
      no-location station branch; add `.lean()`.
- [ ] `pino-http` + request IDs; `prom-client` `/metrics`; a counter for orphaned `IN_PROGRESS`
      tickets so Task 1's sweeper is observable.
- [ ] Reduce `src/index.css` to a reset; `Cache-Control: immutable` for `/assets/*` in `vercel.json`.
- [ ] Commit separately per repo.

---

## Definition of done

- [ ] Backend `tsc` clean, ≥ 747 tests passing
- [ ] Frontend `tsc` clean, ≥ 1242 tests passing, `vite build` succeeds
- [ ] A restart with an in-flight charging session releases its port without user action
- [ ] Killing the backend mid-session leaves the frontend visibly reconnecting, not frozen
