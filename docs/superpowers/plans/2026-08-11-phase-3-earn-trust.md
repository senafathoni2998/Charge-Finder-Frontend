# Phase 3 — Earn trust in the data

> Parent roadmap: `2026-08-11-charge-finder-roadmap.md` · Predecessor: `2026-08-11-phase-2-ship-existing-flows.md`

**Goal:** make the availability number mean something. This is the competitive moat, and the
prerequisite for both two-wheeler support and trip-planner v2.

**The problem in one paragraph.** `availablePorts` only moves when someone charges *through this
app* (`services/charging-ticket/persistence.ts`). For any station with non-Charge-Finder traffic —
which is every real station — the availability shown on the map is fiction. Meanwhile the only
channel a driver has to report a dead charger was removed in Phase 0 (`619bb7b`) because
`submitReport` discarded the note and closed as if it had filed it. Accurate real-world charger
status is the hard problem in this category, and it is fundamentally a crowdsourcing problem.

## Global Constraints

- **Both suites stay green.** Backend `npx jest --ci --runInBand` = 56 suites / **783** tests.
  Frontend `npx vitest run` = 166 files / **1310** tests. Both `tsc --noEmit` clean, `vite build`
  succeeds.
- **Branch:** `feat/phase-3-trust` in both repos, from `feat/phase-2-flows`.
- Every user-facing string lands in **both** `en` and `id`.
- Never weaken a test to make it pass; invert it deliberately and say so in the commit body.

---

## Carried forward from Phase 2 — NOT done

Recorded so they are not quietly lost:

- **Task 3 — geolocation error banner.** Denied or failed geolocation is still entirely silent;
  the user is dropped at the Jakarta default with no explanation. Small. **Folded into Task 6
  below**, since it is the same theme: the app telling the truth about what it knows.
- **Task 6 — forward geocoding proxy + place search.** `api/geocode.ts` still has only
  `reverseGeocode`, so the trip planner requires four raw decimal coordinates
  (`TripForm.tsx:155-192`) and the map search box is a substring match over loaded results —
  typing "Bandung" from Jakarta finds nothing. **Still outstanding. Medium.**
- **Task 8 — mobile layout.** StationDetail's primary CTAs sit 2–3 screens below the fold behind
  placeholder gradients; the selected-station card covers the "my location" button; Profile and
  Trip are only reachable from the map. **Still outstanding. Medium.**
- **Task 9 — bundle + list virtualization.** No `manualChunks`; both locales ship eagerly; the
  station list renders every result unvirtualized. Also the reason two form suites needed the
  vitest timeout raised to 20s. **Still outstanding. Medium.**

Also still carried from Phase 0/1:
- **T11** — re-focus an already-selected station (`MapCanvas.tsx:112-131`). LOW.
- **Admin user paging UI** — API bounded and returns `total` since `80f4853`; frontend still
  shows one page as if it were everything.

---

## Progress

Updated 2026-08-11. Branch `feat/phase-3-trust` in both repos.

| Task | Status | Commit |
|---|---|---|
| 1 `StationCheckIn` + trust score (backend) | ✅ done | `19c8f45` (BE) |
| 2 Wire the report/check-in UI back on | ✅ done | `4d1d2f8` + `6f7be4f` (FE) |
| 3 Session receipt | ⬜ todo | — |
| 4 Denormalize the review star distribution | ⬜ todo | — |
| 5 Marker contrast + non-colour status channel | ⬜ todo | — |
| 6 Geolocation error banner *(from Phase 2)* | ⬜ todo | — |

Backend: **58 suites / 812 tests**, `tsc` clean (phase start: 56 / 783).
Frontend: **170 files / 1319 tests**, `tsc` clean, `vite build` succeeds (phase start: 1310).

**Deviation from the plan in Task 2, deliberate:** the plan said to reuse the existing
five-item report taxonomy. Every option in it was a complaint, and a trust score fed only by
complaints is systematically biased — the most common real interaction is "it worked". The
dialog became a check-in with WORKING first, rather than a grievance form.

---

## Task order

| # | Task | Why here |
|---|---|---|
| 1 | `StationCheckIn` model + endpoint + trust score | The moat. Everything else in the phase is smaller. |
| 2 | Wire the report/check-in UI back on | Phase 0 removed the control because it discarded input; this is what earns it back |
| 3 | Session receipt | The charging flow currently dead-ends at a bare "Done" |
| 4 | Denormalize the review star distribution | `listStationReviews` re-aggregates every review per page view |
| 5 | Marker contrast + a non-colour status channel | Two of four status colours are near-invisible |
| 6 | Geolocation error banner *(carried from Phase 2 Task 3)* | Same theme: say what you know |

Deliberately **not** in this phase: Web Push. It needs VAPID keys, a subscription store and a
service-worker handler, and the notify-at-% feature it would serve is only useful once check-ins
make the underlying data trustworthy. It moves to Phase 4.

---

## Task 1: StationCheckIn + trust score

**Model on the review subsystem** — it already solves the same shape and solves it well:
`models/station-review.ts` (unique index per user+station), `services/station-review-service.ts`
(`recomputeStationRating` denormalising onto the Station document),
`hasCompletedChargingAtStation` as an eligibility gate.

**Differences that matter:**

- A review is one-per-user-forever; a check-in is an **event**, so many per user per station.
  The unique index is therefore *not* on `{station, user}` — it is a per-user-per-window rate
  limit enforced in the controller.
- Reviews are timeless; a check-in is only worth what its **recency** says. The score must decay,
  or a station that worked six months ago outranks one confirmed working this morning.
- Eligibility cannot be `hasCompletedChargingAtStation`: the whole point is capturing reports from
  people who could *not* charge. Gate on **proximity** instead.

**Design:**

- [ ] `StationCheckIn`: `{ user, station, connectorType?, outcome, note?, createdAt }` where
      outcome ∈ `WORKING | BROKEN | OCCUPIED | INACCESSIBLE`. Index `{station, createdAt: -1}`.
- [ ] Rate limit: one check-in per user per station per window (30 min) — enforced in the
      controller with a `countDocuments` on a time range, mirroring the reservation capacity check.
- [ ] Proximity gate: reject when the caller's reported coordinates are further than ~500m from
      the station. A check-in from across the city is not an observation.
- [ ] `recomputeStationTrust(stationId)`: recency-weighted score denormalised onto Station as
      `trustScore` + `trustSampleCount` + `trustUpdatedAt`, exactly as `recomputeStationRating`
      does for ratings. Half-life around 7 days.
- [ ] **Ship the confidence band from day one.** A score computed from two check-ins is worse than
      no score — it looks authoritative and is noise. Below a threshold, expose the count and let
      the UI say "not enough reports yet" rather than printing a number.
- [ ] Invalidate `stationByIdKey` on write, as the review path does.
- [ ] Commit `feat(trust): add station check-ins and a recency-weighted trust score`.

## Task 2: Bring the report control back, wired to something real

Phase 0 removed it (`619bb7b`) because `submitReport` was
`// Canvas-safe demo: just close and reset.` — silently dropping a fault report, which is worse
than offering no way to file one. `ReportDialog` and its unit tests were deliberately kept so this
is a wiring job.

- [ ] `api/checkIns.ts`; reuse the existing five-item issue taxonomy
      (`StationDetail/constants.ts:26-32`), mapping it onto the outcome enum.
- [ ] Surface the trust score on StationCard and StationDetail, with the confidence band.
- [ ] Commit separately per repo.

## Task 3: Session receipt

The flow ends at a bare "Done" (`ChargingDialog.tsx`). No cost, no kWh, no ticket id, nothing to
link to history or to the review the user is now eligible to leave.

- [ ] Persist `deliveredKwh` server-side — it currently exists only in the browser
      (`StationDetail/index.tsx`).
- [ ] Receipt shows kWh, the frozen `amountIdr` (already on the ticket since Phase 2 Task 1),
      duration, ticket id, and links to history and the review form.
- [ ] Extend history beyond the 3-day window (`profile-controllers.ts`).
- [ ] Commit `feat(charging): show a receipt when a session completes`.

## Task 4: Denormalize the review star distribution

`listStationReviews` re-aggregates every review on every public page view
(`station-reviews.ts:141`).

- [ ] Store the distribution on the Station document beside `ratingAverage`; recompute where
      `recomputeStationRating` already runs.
- [ ] Add `setStationReadCacheHeaders` to the reviews list response.
- [ ] Commit `perf(reviews): denormalize the star distribution onto the station`.

## Task 5: Marker contrast and a non-colour status channel

Status is conveyed by hue alone, and two of the four colours are near-invisible against the map.

- [ ] Shape as a redundant channel; marker size for power tier.
- [ ] `aria-labelledby` on all remaining dialogs.
- [ ] Commit `fix(map): make station status legible without relying on colour`.

**Already done, do not redo:** `prefers-reduced-motion` shipped in `547780d`.

## Task 6: Geolocation error banner *(carried from Phase 2)*

- [ ] Actionable banner on MainPage when `geo.error` is set.
- [ ] Commit `fix(main): explain a denied or failed location instead of failing silently`.

---

## Definition of done

- [ ] Backend `tsc` clean, ≥ 783 tests passing
- [ ] Frontend `tsc` clean, ≥ 1310 tests passing, `vite build` succeeds
- [ ] A driver who finds a broken charger can say so, and the next driver sees it
- [ ] A trust score is never shown as authoritative on too few reports
