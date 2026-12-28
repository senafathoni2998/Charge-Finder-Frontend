# Phase 2 — Ship the flows that already exist

> Parent roadmap: `2026-08-11-charge-finder-roadmap.md` · Predecessor: `2026-08-11-phase-1-resilience.md`

**Goal:** make reachable the work that is already written, tested and mounted but has no user
interface — and stop the core comparison loop from resetting itself on every back-navigation.

**Architecture:** almost no new backend. The reservation API, the quote engine and the geocode
client already exist; this phase is mostly frontend plus one backend proxy.

## Global Constraints

- **Both suites stay green.** Backend `npx jest --ci --runInBand` = 56 suites / **783** tests.
  Frontend `npx vitest run` = 159 files / **1244** tests. Both `tsc --noEmit` clean, `vite build`
  succeeds.
- **Branch:** `feat/phase-2-flows` in both repos, from `fix/phase-1-resilience`.
- Commit per task. Never `git push` — not requested.
- Every user-facing string lands in **both** `en` and `id`.
- Never weaken a test to make it pass; invert it deliberately and say so in the commit body.

---

## ⚠ Blocking product decision: what does a reservation actually promise?

This has to be answered before the reservation UI ships, because the honest UI copy differs and
so does the backend work.

**What the code does today** (`services/reservation-service.ts:115-132`,
`controllers/reservation-controllers.ts`):

- Capacity is `count(overlapping ACTIVE reservations) < connector.ports` — measured against the
  connector's **total physical ports**.
- `availablePorts` — the counter charging sessions decrement — is **never consulted or changed**
  by a reservation.
- There is no `NO_SHOW` status (`models/reservation.ts:9` is `["ACTIVE","CANCELLED"]`) and no
  sweeper.

**The consequence:** a 2-port connector can hold 2 reservations *and* 2 walk-up charging sessions
at the same time — four claims on two ports. A driver who reserved can arrive to find both ports
occupied by people who did not.

Three ways out, in ascending cost:

| Option | What ships | Cost |
|---|---|---|
| **A — Advisory** | Reservation is a plan, not a guarantee. UI says so plainly. No backend change. | S |
| **B — Soft hold** | Capacity counts reservations *and* in-flight sessions against `ports`, so the two stop being independent. Still no physical hold. | M |
| **C — Hard hold** | Reservation decrements `availablePorts` at window start and releases on cancel/expiry/no-show. Needs `NO_SHOW`, a sweeper, and a grace period. | L |

**Do not ship ambiguity.** Whichever is chosen, the UI must say exactly that.

---

## Progress

Updated 2026-08-11. Branch `feat/phase-2-flows` in both repos.

**Decisions taken** (2026-08-11):
- **Reservations = Option A, advisory.** A reservation is a plan, not a guarantee; the UI must
  say so plainly. No backend capacity change.
- **Quote = full freeze onto the ticket.**

| Task | Status | Commit |
|---|---|---|
| 1 Freeze the quote | ✅ done | BE + `36d8b3c` (FE) |
| 2 Currency / status localisation | ✅ done | `2e2ff83` (FE) |
| 3 Surface the geolocation error | ⬜ todo | — |
| 4 Filters into `useSearchParams` | ✅ done | `fae99dd` (FE) |
| 5 Keyboard + landmark a11y | ✅ done | `d4f4b2b` (FE) |
| 6 Forward geocoding proxy | ⬜ todo | — |
| 7 Reservation UI (advisory) | ✅ done | `19b7b57` + `17e360d` (FE) |
| 8 Mobile layout | ⬜ todo | — |
| 9 Bundle + virtualization | ⬜ todo | — |

Backend: **56 suites / 783 tests**, `tsc` clean.
Frontend: **166 files / 1310 tests**, `tsc` clean, `vite build` succeeds.

Remaining: Task 3 (geolocation error banner), 6 (geocoding proxy), 8 (mobile layout),
9 (bundle + virtualization).

**Found and fixed while here:** two large form suites (`StationFormCard`, `TripForm`)
intermittently exceeded vitest's 5s default under full parallel load — a different file each
run. Confirmed pre-existing by stashing all changes and reproducing. `testTimeout` raised to
20s; making those components lighter belongs to Task 9.

---

## Task order

| # | Task | Depends on |
|---|---|---|
| 1 | Freeze the quote onto the ticket | — |
| 2 | Currency, distance and status localisation | — |
| 3 | Surface the geolocation error | — |
| 4 | Filters + selection into `useSearchParams` | — |
| 5 | Keyboard and landmark accessibility | — |
| 6 | Forward geocoding proxy + place search | — |
| 7 | Reservation UI | the decision above |
| 8 | Mobile layout: sticky CTA, nav, z-index | — |
| 9 | Bundle: `manualChunks`, lazy locales, list virtualization | — |

---

## Task 1: Freeze the quote onto the ticket

The pricer (`services/payment/pricing.ts`, shipped in `e2ffd66`) has exactly one production
caller and the frontend never calls `/quote` — the browser computes the price it displays
(`StationDetail/utils.ts`). So the number shown to the user and the number the server would
charge are computed in two places and can disagree.

- [ ] Backend: persist `amountIdr`, `pricePerKwhIdr`, `quotedAt` on ChargingTicket at
      request-ticket time, from `quoteTicketAmount` — not from anything the client sends.
- [ ] Frontend: call `GET /stations/:id/quote` and display *that*; delete the browser-side
      price computation.
- [ ] Test: a station whose pricing changes between quote and request still bills the quoted
      amount.
- [ ] Commit `feat(charging): quote server-side and freeze the amount onto the ticket`.

## Task 2: Currency, distance and status localisation

- [ ] `utils/distance.ts:16` — `toLocaleString("en-US")` renders IDR as "IDR 2,700" instead of
      "Rp 2.700". Replace with `Intl.NumberFormat` bound to the active i18n locale.
- [ ] `utils/distance.ts:7` — `statusLabel` returns hardcoded English while `common.json` already
      has the Indonesian strings and `StationFormCard.tsx:207` already uses them correctly.
- [ ] Update `distance.test.ts`, which pins the current English/en-US output.
- [ ] Commit `fix(i18n): format currency, distance and station status for the active locale`.

## Task 3: Surface the geolocation error

Denied or failed geolocation is entirely silent — the user is dropped at the Jakarta default with
no explanation. This is what made the `FitBounds` bug (fixed in `3ab43ee`) so confusing.

- [ ] Actionable banner on MainPage when `geo.error` is set: what happened, and the one thing they
      can do about it.
- [ ] Commit `fix(main): explain a denied or failed location instead of failing silently`.

## Task 4: Filters + selection into `useSearchParams`

Every back-navigation from a station detail wipes filters, search, selection and viewport — and
comparing options *is* the core loop. The comment at `MainPage/index.tsx:48` already says to do
this.

- [ ] Move `q`, `status`, `connectorSet`, `minKW`, `radiusKm`, `selectedId` into search params.
- [ ] Keep the URL readable — omit params at their default rather than serialising everything.
- [ ] Commit `feat(main): keep search state in the URL so back-navigation and sharing work`.

## Task 5: Keyboard and landmark accessibility

The station list is the only non-map path to a station and is **not keyboard-reachable at all**:
plain `div`s with click handlers. Map markers live only on a `<canvas>`.

- [ ] `StationCard` → `CardActionArea`; list → `<ul>/<li>`.
- [ ] One `<main>`, a skip link, one `<h1>` per page.
- [ ] `aria-live` on charging progress; `aria-labelledby` on all 7 dialogs.
- [ ] Commit `fix(a11y): make the station list keyboard-navigable and add page landmarks`.

## Task 6: Forward geocoding proxy + place search

`api/geocode.ts` has only `reverseGeocode`. The trip planner therefore requires four raw decimal
coordinates (`TripForm.tsx:155-192`), and the map search box is a substring match over
already-loaded results — typing "Bandung" from Jakarta finds nothing.

- [ ] Backend proxy endpoint + Redis cache. Nominatim's public endpoint will rate-limit at this
      DAU, and proxying also stops leaking user coordinates to a third party from the browser.
- [ ] Autocomplete in `TripForm`; wire the map search box to recentre and refetch.
- [ ] Commit separately per repo.

## Task 7: Reservation UI

Gated on the decision above.

- [ ] `api/reservations.ts`, a `/reservations` route, a Reserve action on StationDetail,
      upcoming/past on Profile, cancel.
- [ ] Ship read/create/cancel only — no recurrence, no virtual queue.
- [ ] Commit `feat(reservations): add the UI for the existing reservation API`.

## Task 8: Mobile layout

- [ ] Sticky bottom action bar on StationDetail; Actions/Pricing above the fold; drop the
      placeholder gradient photos.
- [ ] Fix the FAB/selected-card z-index collision; make the location button actually `setView`.
- [ ] Persistent bottom nav so Profile and Trip are reachable off the map.
- [ ] Commit `fix(mobile): put the primary actions within reach`.

## Task 9: Bundle and list performance

- [ ] `manualChunks` (react / router / mui); lazy locale namespaces.
- [ ] Virtualize the station list; `React.memo` + `useCallback`; debounce `q`.
- [ ] Commit `perf(ui): split vendor chunks and virtualize the station list`.

---

## Carried forward from earlier phases

- **T11** — re-focus an already-selected station (`MapCanvas.tsx:112-131`). Needs a monotonic
  focus token from `MainPage`. LOW severity.
- **Admin user paging UI** — the API is bounded and returns `total` since `80f4853`, but the
  frontend still shows one page as if it were everything.

## Definition of done

- [ ] Backend `tsc` clean, ≥ 783 tests passing
- [ ] Frontend `tsc` clean, ≥ 1244 tests passing, `vite build` succeeds
- [ ] A user can reserve a slot and see it on their profile
- [ ] Back-navigation from a station preserves filters, selection and viewport
- [ ] The station list can be operated with a keyboard alone
