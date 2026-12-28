# Phase 0 — Stop shipping what's broken or dishonest

> **For agentic workers:** implement task-by-task. Steps use checkbox (`- [ ]`) syntax.
> Parent roadmap: `2026-08-11-charge-finder-roadmap.md`.

**Goal:** make production actually function, close what the fix for it arms, and remove every claim
the product cannot back.

**Architecture:** no new subsystems. Almost every fix is a guard, a clamp, or a config value in code
that already exists. The two security fixes (T1, T2) are a single atomic unit — shipping T1 without
T2 is strictly worse than shipping neither.

**Tech Stack:** Express 5 / Mongoose 9 / Redis / `ws` / Jest — React 19 / Vite 7 / MUI 7 / Vitest.

## Global Constraints

- **Both suites stay green.** Backend `npx jest --ci --runInBand` = 49 suites / 723 tests.
  Frontend `npx vitest run` = 159 files / 1230 tests. Both `tsc --noEmit` clean. Any task that
  reduces these counts without deleting a test on purpose is a failed task.
- **Branch:** `fix/phase-0-critical` in both repos. Backend branched from
  `feat/ticket-quote-endpoint` (commit `e2ffd66`), which must stay in the ancestry.
- Backend paths are relative to `Charge_Finder_Backend/`, frontend to `Charge_Finder_Frontend/`.
- Commit per task. Conventional commits. Never `git push` — not requested.
- **T1 and T2 land in one commit.** Do not split them.
- Never weaken a test to make it pass. Where an existing test pins wrong behaviour
  (`rateLimit.test.ts:231`), change the test deliberately and say so in the commit body.

---

## Progress

Updated 2026-08-11. Backend branch `fix/phase-0-critical` (from `feat/ticket-quote-endpoint`).

| Task | Status | Commit |
|---|---|---|
| — Preserve the 2026-07-16 quote-engine WIP | ✅ done | `e2ffd66` |
| T1+T2 Cross-site cookie + WS origin check | ✅ done | `d9277f4` |
| T3 Ticket state guard on complete/cancel | ✅ done | `d67c5d8` |
| T4 Rate-limit bucket key | ✅ done | `bd35c9d` |
| T5 Station pricing merge | ✅ done | `0e2ed82` |
| T9 Clamp `limit` / `radiusKm` | ✅ done | `db21085` |
| T8 TOCTOU charging-timer leak | ✅ done | `a8484d1` |
| T10 Map centres on the user | ✅ done | `3ab43ee` (FE) |
| T12 Remove demo credentials | ✅ done | `ab0c2f2` (FE) |
| T6 `notes: null` | ✅ done | `ecedc56` (FE) + BE |
| T7 Fast/ultra rates in the admin form | ✅ done | `04ea161` (FE) |
| T11 Re-focus a selected station | ⬜ todo | needs a focus token from MainPage |
| T14 Loading vs empty | ✅ done | `4fcafc2` (FE) |
| T13 Honest copy | ✅ done | `619bb7b` (FE) |
| T15 Config, indexes, hygiene | ✅ done | folded into Phase 1 — backend in `f186e04`, frontend in `547780d` |

Backend: **52 suites / 747 tests passing**, `tsc` clean (was 49 / 723).
Frontend: **159 files / 1242 tests passing**, `tsc` clean, `vite build` succeeds (was 1230).

Remaining: **T11** (re-focus a selected station — needs a focus token threaded from
MainPage, more invasive than first scoped) and **T15** (config/index hygiene:
compression, geo projection, ChargingHistory index, Redis limits in compose,
index.css reset, immutable asset caching, trip-planner wall-clock budget).

---

## Task order and grouping

| Group | Tasks | Why this order |
|---|---|---|
| A — Security, atomic | T1+T2, T3, T4 | Production is non-functional until T1; T2 must ship with it |
| B — Data integrity | T5, T6, T7 | Money and admin correctness |
| C — Availability | T8, T9 | Uptime decay and the unauthenticated Redis fill |
| D — Frontend correctness | T10, T11 | The map bug and the contract bugs |
| E — Honesty | T12, T13, T14 | Remove claims the product can't back |
| F — Cheap wins | T15 | Config and index changes with no behaviour risk |

---

## Group A — Security

### Task 1+2: Cross-site session cookie **and** WebSocket origin check *(one commit)*

**Files:**
- Modify: `src/session/session.ts:18-23`
- Modify: `src/app.ts:56-111` — extract the allowlist into a reusable predicate
- Modify: `src/realtime/charging-progress.ts:338-370`
- Test: `src/session/__tests__/session.test.ts`, `src/realtime/__tests__/charging-progress.test.ts`

**Interfaces:**
- Produces: `isAllowedOrigin(origin: string | undefined): boolean` exported from `src/app.ts`
  (or a new `src/config/origins.ts` if that avoids an import cycle with `charging-progress.ts` —
  check the cycle before choosing).

**Why together:** `SameSite=Lax` is the only thing currently preventing the CSWSH in T2. Fixing the
cookie without the origin check turns a broken-but-inert deployment into a working-and-exploitable one.

- [ ] **Step 1:** Write failing tests: (a) session cookie is `sameSite:"none"`, `secure:true` when
      `config.isProduction`, and `"lax"`/`false` otherwise; (b) the WS upgrade handler destroys the
      socket with 403 for a disallowed `Origin`, for a **missing** `Origin`, and proceeds for an
      allowlisted one.
- [ ] **Step 2:** Run both — expect FAIL.
- [ ] **Step 3:** Extract the `allowedOrigins` array + membership check out of the `app.ts` CORS
      middleware into `isAllowedOrigin`. Point the existing CORS middleware at it so there is one
      source of truth.
- [ ] **Step 4:** `session.ts`: `sameSite: config.isProduction ? "none" : "lax"`. `secure` already
      tracks `config.isProduction` — leave it.
- [ ] **Step 5:** `charging-progress.ts`: before `wss.handleUpgrade`, reject when
      `!isAllowedOrigin(request.headers.origin)` with `HTTP/1.1 403 Forbidden` + `socket.destroy()`.
      Reject a missing Origin too — browsers always send one on a WS handshake, and non-browser
      clients are not a supported caller.
- [ ] **Step 6:** Run both suites — expect PASS.
- [ ] **Step 7:** Commit `fix(security): send session cookie cross-site and origin-check the WS upgrade`.
      Body must state the deployment prerequisite below.

> **⚠ DEPLOYMENT PREREQUISITE — this fix is inert until it is met.**
> `SameSite=None` is ignored by browsers unless the cookie is also `Secure`, and `Secure` cookies
> are only sent over HTTPS. The backend currently answers on `http://76.13.22.140:5000`
> (`vercel.json:19`). **Terminate TLS in front of the backend before deploying this**, or production
> stays broken for a different reason. Also confirm `CORS_ORIGINS` in the production env lists the
> real Vercel origin.

---

### Task 3: Ticket state guard on complete / cancel

**Files:**
- Modify: `src/controllers/station/charging/complete-charging.ts:43`
- Modify: `src/controllers/station/charging/cancel-charging.ts:50`
- Test: `src/controllers/station/__tests__/station-charging.test.ts`

Mirrors the guard `update-progress.ts:57-62` already carries (added in `e2ffd66`).

- [ ] **Step 1:** Failing tests: `completeCharging` and `cancelCharging` each 404 when the newest
      ticket is `NOT_STARTED`, and the `findOne` filter contains `chargingStatus: "IN_PROGRESS"`.
- [ ] **Step 2:** Run — expect FAIL (currently they succeed and write history).
- [ ] **Step 3:** Add `chargingStatus: "IN_PROGRESS"` to both ticket lookups.
- [ ] **Step 4:** Run backend suite — expect PASS.
- [ ] **Step 5:** Commit `fix(charging): only complete or cancel a session that actually started`.

**Note:** only `complete-charging` is the review-gate bypass — `cancel-charging` writes outcome
`CANCELLED`, which `hasCompletedChargingAtStation` does not match. Fix both anyway; cancel currently
fabricates history rows and deletes a merely-requested ticket.

---

### Task 4: Rate-limit bucket key

**Files:**
- Modify: `src/middleware/rateLimit.ts:17-33`
- Test: `src/middleware/__tests__/rateLimit.test.ts` — **`:231` currently pins the bug**

- [ ] **Step 1:** Rewrite the test at `:231` ("uses x-forwarded-for header when available") to assert
      the opposite: a spoofed `X-Forwarded-For` does **not** change the bucket key; the key follows
      `req.ip`. Add a test that `/api/stations/AAA` and `/api/stations/BBB` share a bucket, and that
      `/api/x/` and `/API/X` do not each get their own.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Drop the manual header parse; use `req.ip`. Key the route on the matched Express
      route pattern (`req.route?.path` / `req.baseUrl`) rather than the concrete URL, lowercased with
      any trailing slash stripped.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Commit `fix(ratelimit): key buckets on req.ip and the route pattern, not spoofable input`.

**Deployment note:** set `trust proxy` to the real number of proxy hops (`app.ts:64` currently `1`).
If it is too high, `req.ip` becomes spoofable again by the same mechanism.

**Deferred to Phase 1** (recorded so it is not lost): per-email keying on login, and making the
limiter fail **closed** on auth routes (`rateLimit.ts:54` currently fails open).

---

## Group B — Data integrity

### Task 5: Station pricing — merge, don't replace

**Files:**
- Modify: `src/controllers/station/station-admin.ts:177-195`
- Test: `src/controllers/station/__tests__/station-admin.test.ts`

- [ ] **Step 1:** Failing test: PATCH with a `pricing` body containing only `currency` + `perKwh`
      leaves an existing `fastPerKwh`/`ultraFastPerKwh` intact.
- [ ] **Step 2:** Run — expect FAIL (both are wiped today).
- [ ] **Step 3:** Merge the incoming `pricing` over the stored subdocument instead of assigning.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Commit `fix(station): merge pricing on update instead of replacing it`.

**Related, same root cause (T5 theme), do in the same task if it stays small:** the `connectors`
array is also replaced wholesale (`station-admin.ts:177`), which discards live `availablePorts`.
Merge by connector `type`, keeping the server's `availablePorts`. If this grows, split it out and
record it as Phase 1 work rather than half-doing it.

---

### Task 6: `notes: null` no longer 422s

**Files:**
- Modify: `src/pages/AddStation/stationFormUtils.ts:147` *(frontend — the primary fix)*
- Modify: `src/routes/station-routes.ts:42,76` *(backend — defensive)*
- Test: `src/pages/AddStation/__tests__/` + `src/routes/__tests__/station-routes.test.ts`

- [ ] **Step 1:** Failing frontend test: an empty Notes field produces a payload with **no** `notes`
      key (not `notes: null`).
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Frontend: omit the key — `...(v.notes.trim() ? { notes: v.notes.trim() } : {})`.
- [ ] **Step 4:** Backend: `.optional({ values: "null" })` on both `notes` checks so a null from any
      other client is tolerated rather than 422'd.
- [ ] **Step 5:** Run both suites — expect PASS.
- [ ] **Step 6:** Commit `fix(station): stop sending notes:null, and tolerate it server-side`.

---

### Task 7: Fast / ultra-fast pricing reaches the admin form

**Files:**
- Modify: `src/forms/schemas.ts`, `src/pages/AddStation/stationFormUtils.ts:139`,
  `src/pages/AddStation/components/StationFormCard.tsx`
- Test: `src/forms/__tests__/stationFormSchema.test.ts`, `stationFormUtils` tests

Depends on Task 5 — without the backend merge, the form still can't express these safely.

- [ ] **Step 1:** Failing tests: the schema accepts optional `fastPerKwh`/`ultraFastPerKwh`; the
      payload builder round-trips them; loading a station with both populates the form.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Add both fields to the zod schema (optional, non-negative), the form defaults, the
      payload builder, and two inputs in `StationFormCard`.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Commit `feat(station): expose fast and ultra-fast per-kWh rates in the admin form`.

---

## Group C — Availability

### Task 8: TOCTOU charging-timer leak

**Files:**
- Modify: `src/realtime/charging-progress.ts:175-319`
- Test: `src/realtime/__tests__/charging-progress.test.ts`

The guard `chargingTimers.has()` runs at `:191` but the map is only written at `:316`, after the
`await` at `:197`. Two concurrent calls both pass. Four call sites reach this on the happy path
(`start-charging.ts:404`, the WS `connection` handler `:470`, `active-ticket.ts:121`,
`update-progress.ts:178`). Each orphan writes to Mongo every 5 s forever.

- [ ] **Step 1:** Failing test: two concurrent `ensureChargingProgressTimer` calls for the same
      ticket id create exactly one interval.
- [ ] **Step 2:** Run — expect FAIL (two intervals).
- [ ] **Step 3:** Claim the map slot synchronously right after the `has()` check, before the IIFE;
      replace the placeholder with the real interval id at `:316`; bail out of the IIFE if the
      placeholder was removed while awaiting.
- [ ] **Step 4:** Make `tick()` capture its own interval id in the closure and `clearInterval(myId)`
      directly on the `matchedCount === 0` path, so a timer can always clear itself even if the map
      entry is gone. Keep `clearChargingProgressTimer` for external callers.
- [ ] **Step 5:** Run — expect PASS.
- [ ] **Step 6:** Commit `fix(charging): claim the timer slot synchronously to stop orphaned intervals`.

---

### Task 9: Clamp `limit` on the public station read

**Files:**
- Modify: `src/controllers/station/station-read.ts:220,260-261`
- Test: `src/controllers/station/__tests__/station-read.test.ts`

Unclamped `limit` flows into `$geoNear`'s `$limit` *and* into the Redis cache key, on a public
endpoint, against a Redis with no `maxmemory` and no eviction policy — filling it logs out every user
while the rate limiter fails open.

- [ ] **Step 1:** Failing tests: `?limit=100000` is clamped to `DEFAULT_NEARBY_LIMIT`;
      `radiusKm` is clamped and quantized before reaching `stationGeoKey`.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** `Math.min(limit, DEFAULT_NEARBY_LIMIT)`; clamp + quantize `radiusKm`, mirroring
      `station-reviews.ts:122-125`.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Commit `fix(stations): clamp limit and radius before the geo query and cache key`.

**Companion, not code:** Redis hardening (`maxmemory` + `allkeys-lru`, AOF + volume, drop the
`6379` host bind, add auth) in `docker-compose*.yml` — do it in Task 15.

---

## Group D — Frontend correctness

### Task 10: Map centres on the user

**Files:**
- Modify: `src/components/Map/MapCanvas.tsx:79-104`
- Test: `src/components/Map/__tests__/MapCanvas.test.tsx`

`boundsFromStations([])` returns *finite* Jakarta bounds (`src/utils/distance.ts:50-62`), so the
`Number.isFinite` guard passes on the first empty render and `didFitRef` latches forever.

- [ ] **Step 1:** Failing test: `FitBounds` does not call `map.fitBounds` while `stations` is empty,
      and does call it on the first render where stations are present.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** `if (didFitRef.current || !stations.length) return;` and add `stations.length` to
      the dependency array. `FitBounds` needs access to the station count — pass it, or move the
      empty check into the caller that builds `bounds`.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Commit `fix(map): don't consume the one-shot fit on the empty-state fallback bounds`.

**Note:** `MapCanvas.test.tsx` mocks react-leaflet, so assert on the mocked `fitBounds` — no renderer
is exercised.

---

### Task 11: Selected-station focus can be re-triggered

**Files:**
- Modify: `src/components/Map/MapCanvas.tsx:112-131`
- Test: same file's test

`FocusStation` early-returns on an unchanged `selectedId`, so re-clicking the same sidebar row after
panning away does nothing. Compounds Task 10.

- [ ] **Step 1:** Failing test: selecting station A, panning, then selecting A again re-centres.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Replace the `lastIdRef` comparison with a monotonic focus token `{id, n}` supplied
      by the caller, so a repeat selection is a distinct value.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Commit `fix(map): allow re-focusing an already-selected station`.

---

## Group E — Honesty

### Task 12: Remove demo credentials from the login form

**Files:**
- Modify: `src/pages/Login/index.tsx:27,92`
- Modify: `src/pages/Login/components/LoginFormCard.tsx` (the `defaultPassword` prop)
- Test: `src/pages/Login/__tests__/index.test.tsx`

Every returning user is currently guaranteed one failed sign-in.

- [ ] **Step 1:** Failing test: with no remembered email, the email field renders empty and the
      password field has no default value.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Drop the `?? "demo@chargefinder.com"` fallback and remove the `defaultPassword`
      prop entirely (delete it from the component's props, not just the call site).
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Commit `fix(login): stop prefilling demo credentials`.

---

### Task 13: Honest copy for what isn't built

**Files:**
- Modify: `src/pages/Login/index.tsx:50` (forgot-password toast)
- Modify: `src/pages/StationDetail/constants.ts:8` (payment methods), `:37` (`TOTAL_CHARGE_MINUTES`)
- Modify: `src/pages/StationDetail/hooks/useReportShare.ts:40-44` (report stub)
- Modify: `src/i18n/locales/en/*.json` + `src/i18n/locales/id/*.json` — **both, always**
- Test: affected component tests

- [ ] **Step 1:** Failing tests: the charging dialog never renders an "estimated time remaining"
      label with no value; the payment step offers one honest option; the Report control is absent
      (or clearly labelled unavailable).
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Fix `TOTAL_CHARGE_MINUTES = 0` so the label is suppressed rather than rendered
      empty. Collapse the three fake payment methods to one. Replace the forgot-password toast copy
      with something true. **Remove the Report button** — Phase 3 wires it to a real endpoint; until
      then a control that silently discards input is worse than no control.
- [ ] **Step 4:** Add/adjust keys in **both** locale files. Verify no key exists in `en` without `id`.
- [ ] **Step 5:** Run — expect PASS.
- [ ] **Step 6:** Commit `fix(ui): remove controls and labels the product cannot back`.

---

### Task 14: Loading is distinguishable from empty

**Files:**
- Modify: `src/pages/MainPage/index.tsx:54-91` (add a stations-loading flag)
- Modify: `src/pages/MainPage/components/StationsList.tsx:38-46`
- Modify: both locale `mainPage.json`
- Test: `src/pages/MainPage/__tests__/index.test.tsx`, `StationsList.test.tsx`

"No stations match your filters" currently renders during every fetch and on network failure, so a
first-time user sees a failure and blames their own filters.

- [ ] **Step 1:** Failing tests: while loading → skeletons, not the empty message; on fetch error →
      an error state with a retry affordance; genuinely empty → the empty message; filtered to zero
      with results loaded → a *different* message that offers to clear filters.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Add `stationsLoading` and `stationsError` state; branch the four cases.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Commit `fix(main): distinguish loading, error, empty and filtered-out states`.

**Also fold in here if it stays small:** surface `geo.error` with an actionable banner — denied
geolocation is currently entirely silent, which is what makes Task 10's bug so confusing.

---

## Group F — Cheap wins

### Task 15: Config, indexes and hygiene

No behaviour risk; batch into one commit per repo.

**Backend:**
- [ ] `compression()` middleware in `app.ts` (add the dependency).
- [ ] `$project` on the geo pipeline to drop the fields the map never reads (~65% of payload,
      much of it CSS gradient strings).
- [ ] Index `{ user: 1, endedAt: -1 }` on `models/charging-history.ts` — the query sorts on `endedAt`
      but the only index is on `createdAt`.
- [ ] `docker-compose*.yml`: Redis `maxmemory` + `allkeys-lru`, AOF + a volume, remove the `6379`
      host port bind, add auth.
- [ ] Wall-clock budget (~150 ms) inside `trip-planner-service.ts` `search()` — measured at 819 ms
      for 1,000 candidate stations and 1,581 ms for 2,000, and `fetchCorridorStations` can reach 2,000.
- [ ] Commit `chore(perf): compression, geo projection, history index and Redis limits`.

**Frontend:**
- [ ] Reduce `src/index.css` to a reset — drop `background-color:#242424` (dark flash before React
      mounts) and `font-synthesis:none`.
- [ ] `vercel.json`: `Cache-Control: immutable` for `/assets/*`.
- [ ] Commit `chore(ui): reduce starter CSS to a reset and cache hashed assets immutably`.

**Not code — needs the human:**
- [ ] Set `VITE_MAPTILER_KEY` in Vercel production. The dev-only public-OSM fallback
      (`MapCanvas.tsx:38-48`) is live today, which is both a rate-limit exposure and an ODbL
      attribution problem.
- [ ] Terminate TLS in front of the backend (prerequisite for T1).
- [ ] Verify `CORS_ORIGINS` lists the real production origin.

---

## Deliberately deferred out of Phase 0

Recorded so they are not silently dropped:

- `bcryptjs` → `@node-rs/bcrypt` — a dependency swap on the auth path deserves its own change with
  a login round-trip test; it is a CPU win, not a correctness fix. **Phase 1.**
- `rolling: true` on the session — pairs with the bcrypt work. **Phase 1.**
- Session revocation (`sess-index:<userId>` Redis set) — needed for demoted admins, deleted users
  and password changes. Real design work. **Phase 1.**
- CSRF defence for multipart admin routes — latent until T1 ships, then real. **Phase 1, early.**
- `availablePorts` derived rather than stored (theme T2) — the structural fix behind five findings.
  **Phase 1.**

---

## Definition of done

- [ ] Backend: `npx tsc --noEmit` clean, `npx jest --ci --runInBand` ≥ 723 tests passing
- [ ] Frontend: `npx tsc --noEmit` clean, `npx vitest run` ≥ 1230 tests passing
- [ ] `npx vite build` succeeds
- [ ] Every task committed separately on `fix/phase-0-critical` in its repo
- [ ] The three human-only items above are reported to the user as outstanding
