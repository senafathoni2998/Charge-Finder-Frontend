# Charge Finder Frontend

A React single-page application for finding EV charging stations on an interactive map, planning a trip along them, reserving a slot, and following a charging session live. In English and Indonesian, installable, and still usable without a connection.

## About the project

Charge Finder is split across two sibling repositories developed together:

- **`Charge_Finder_Frontend`** (this repo) — the React 19 + Vite SPA that users interact with.
- **`Charge_Finder_Backend`** — the REST + WebSocket API that provides station data, authentication, charging sessions, and admin operations.

This frontend talks to the backend over HTTP (cookie-based sessions) and over a WebSocket for live charging progress. Point it at a running backend via the `VITE_APP_BACKEND_URL` environment variable (see [Getting Started](#getting-started)).

## Features

**Real stations and samples**
- The map shows the charging stations that are really there in Indonesia, from [Open Charge Map](https://openchargemap.org) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited wherever they are shown). They are information only: where they are, who runs them, plugs, power, the price when somebody wrote it down, and what drivers report. Nobody tells this app which ports are free, so it does not say so, and it leads to the operator's own app to charge.
- The switch "Sample stations" (`/?samples=1`) shows made-up stations instead. That is where tickets, charging, reservations and reviews can be tried, all simulated.
- A station is a real one when it has a `source` (`isReal` in `src/utils/stations.ts`). The app asks the server for one kind at a time (`?kind=real` or `?kind=sample`).

**Map & discovery**
- Interactive Leaflet map with a canvas renderer (`preferCanvas`), rendering all station markers to a single `<canvas>` instead of one SVG node each (SVG fallback under jsdom for tests).
- Marker clustering via `supercluster` (cluster radius 64, max zoom 17); cluster bubbles are sized by point count and expand-on-click via `getClusterExpansionZoom`.
- Viewport-driven station fetching — panning the map emits a debounced (400 ms) `onViewportChange(lat, lng, radiusKm)` that refetches nearby stations, with pan-distance thresholding to prevent refetch loops.
- Color coding on markers: a real station is purple, amber when drivers report it as broken, and red when it is closed. A sample shows its status: available (cyan), busy (amber), offline (red), charging-here (green).
- Auto-fit-to-bounds, focus-on-selected-station, and a legend.
- "Battery almost empty": from how far the car still gets, the closest real station that is not reported as broken and the closest that drivers report as working, by road (estimated). Works on the last saved stations without a connection.
- MapTiler raster tiles (`streets-v2`, 512 px, zoom offset −1) when `VITE_MAPTILER_KEY` is set, with public OpenStreetMap tiles as a dev fallback; attribution always rendered.

**Charging (at sample stations)**
- Station screen with connectors, prices per charging speed, amenities, reviews, a trust score made of recent drivers' check-ins ("did it work?"), and what they found in the last 7 days.
- Dialogs to buy a ticket (always with the price the server quotes), start charging, reserve a slot, check in, and share the station.
- Paying for a ticket on a page of Midtrans, only in its test mode, when the server is set up for it (`MIDTRANS_SERVER_KEY` there). The app gives a card for testing to pay with. Somebody who comes back without paying can go on, and a ticket that was not used can be cancelled for its money. Otherwise paying is a simulation, and the page says so.
- "Tell me when a port is free" at a station that is full, and the news that charging is done: notifications that also arrive while the app is closed, when the server is set up for them (`VAPID_PRIVATE_KEY` there). `public/sw.js` shows them. On an iPhone they need the app on the home screen. They end on a browser when somebody signs out there, or when their session turns out to have ended.
- Live charging progress over a WebSocket (`/ws/charging-progress?stationId=…`) — handles `initial` / `started` / `progress` / `completed` / `cancelled` frames (camelCase and snake_case tolerant), driving progress %, battery %, and estimated completion in component state.
- Auto-completes a session at ≥100% progress; REST actions for start / progress / complete (with cancel) / cancel.
- The cars, and the battery of the one that charges, are asked for again every 60 s while a session is running.

**Trips**
- Plan a trip between two places, found by name or put on the map: the quickest way along real stations that fit the car's plugs and range, with the charging stops and who runs them. Where the server knows the roads (`ROUTING_URL` there) the map shows the road itself, with real distances and the time to drive; otherwise the distances are estimates, and the page says so. Trips can be saved.

**Directions**
- The way to a station or a stop on the app's own map, with every turn, how long it takes and what is left in the battery by then. Google Maps is only a link next to it. Needs a server with Valhalla (`DIRECTIONS_URL` in the backend).
- Guidance while driving, still marked as a trial: the next turn on a full screen and out loud, the car on the map, and another way when it leaves this one. It needs the screen on and the app open, because browsers stop telling a page where the phone is otherwise. Everything that decides what to say is in `src/pages/Route/guidance.ts` and knows nothing of the screen.

**Accounts & profile**
- Email/password login and signup with cookie-based sessions.
- Signing in with Google, when the server is set up for it (`GOOGLE_CLIENT_ID` there). The browser goes to the server, on to Google, and comes back to `/login/google` signed in. No script of Google runs on any page. Whoever has no password yet can create one from the profile.
- Profile screen (react-router `loader`/`action`) with edit-profile (multipart avatar upload), change-email, change-password, reservations, charging history per month with its total and receipts, and logout.
- Manage vehicles/cars: add and edit cars with connector types, power and what is in the battery; an active car can be used to filter the map. A battery level is shown with its age, and one older than three hours is not used for any advice.

**Admin**
- Admin dashboard for station and user management plus stats, gated by both authentication and the `admin` role.
- Up to five photos for every station, a sample or a real one, on the page of the station itself. The browser makes them small, in two sizes, and leaves out where they were taken.

**Pictures of stations**
- Every station has something to look at: its photos, or else illustrations of a place like it, its charger and its plug. `src/utils/stationPictures.ts` chooses them by the name, the power and the connectors. They are never mixed with photos, and say that they are illustrations.
- The illustrations in `src/assets/stations` were rendered for this app. There is nothing in them that belongs to somebody else.
- A list of stations with something that is probably wrong (reported broken, closed with people coming, odd prices or ports, not on the map), what harms drivers most first.
- Add/edit sample stations (with a map location picker) and create users. A real station can only be closed and opened again, and given photos, on its own page; the rest is corrected at Open Charge Map.

**Cross-cutting**
- Forms built on react-hook-form + zod with a single validation source of truth (`src/forms/schemas.ts`).
- Internationalization (i18next) in English and Indonesian across 21 namespaces, with a browser language detector.
- Responsive shell: a fixed filters sidebar on desktop; a search bar above the map, with a sheet that slides up from below, on phones.
- Installable, and usable without a connection (see [Offline and updates](#architecture)).
- Vercel Analytics + Speed Insights, and imperative SEO/OG meta management.

## Tech Stack

| Area | Libraries |
|---|---|
| Core | React 19.3, TypeScript 6.0, Vite 8.4 |
| Routing | react-router 8.5 (data router: `createBrowserRouter` + `RouterProvider`) |
| State | Redux Toolkit 2.15, react-redux 9.3 |
| UI | MUI 9.6 (`@mui/material`, `@mui/icons-material`) + Emotion 11 |
| Maps | leaflet 1.9.4, react-leaflet 5.0, supercluster 9.1 |
| Forms | react-hook-form 7.92, zod 4.6, `@hookform/resolvers` 7.0 |
| i18n | i18next 27.2, react-i18next 18.0, `i18next-browser-languagedetector` 8.3 |
| Analytics | `@vercel/analytics` 2.0, `@vercel/speed-insights` 2.1 |
| Tooling | Vitest 5, `@testing-library/react` 16, jsdom 31, ESLint 10 |

## Architecture

The app is a client-rendered SPA. Data flows from routed pages into a thin typed API layer and out to the backend over HTTP + WebSocket; cross-cutting UI/auth state lives in Redux.

```
index.html → main.tsx
  └─ <Provider store>          Redux Toolkit store (auth slice)
       └─ <RouterProvider>     createBrowserRouter (3 route trees)
            ├─ RootLayout      app shell: glassmorphic AppBar, back/title/lang/admin/profile/filters,
            │    └─ <Outlet>   route-transition Backdrop, lazy-loaded pages
            │         └─ pages/<Feature>/index.tsx
            │              ├─ local components/ + hooks/ + utils/constants
            │              ├─ react-hook-form + zod (src/forms/schemas.ts)
            │              └─ data access:
            │                   ├─ src/api/* → apiRequest<T>()  → HTTP (credentials: include)
            │                   └─ WebSocket (StationDetail)     → live charging progress
            ├─ /login  (RedirectIfAuth, own shell)
            ├─ /login/google (own shell)
            └─ /signup (RedirectIfAuth, own shell)
```

**Request/data flow**
- **Routing → pages:** `src/router/route.ts` defines three top-level trees. Every page is code-split via `lazy:` importers and shares an `errorElement` (`RouteError`). Guards (`RequireAuth`, `RequireAdmin`, `RedirectIfAuth`) read `state.auth` from Redux and are wired as pathless layout routes.
- **Pages → API:** Most data access goes through `src/api/client.ts`'s `apiRequest<T>()`, which returns a discriminated `ApiResult<T>` (`{ ok:true, status, data } | { ok:false, status, error, aborted? }`), prepends `VITE_APP_BACKEND_URL`, sends `credentials: "include"`, applies a timeout (15 s, or 60 s for a photo) merged with the caller's `AbortSignal`, and localizes errors via the `api` i18n namespace. Domain modules (`stations`, `charging`, `tickets`, `reservations`, `reviews`, `trips`, …) wrap it. It is the only place that calls `fetch`.
- **Auth/session:** Cookie-based — every request carries the backend session cookie. A JWT is also stored in `localStorage` for client-side use only (there is no `Authorization`/`Bearer` header); after Google it is only the time of signing in. The `auth` slice is hydrated from `localStorage` on startup; page-level storage modules handle persistence. `src/utils/session.ts` asks `GET /auth/session` whether the person is still signed in: when the app opens, after any 401 or 403, when the server closes the charging socket with 1008, and when another tab signs in or out. Whoever is not any more is signed out here and told why; without an answer nothing changes.
- **Live charging:** `buildChargingSocketUrl(stationId)` derives `ws`/`wss` from `VITE_APP_BACKEND_URL` and opens `new WebSocket(...)` in `StationDetail`; live charging state lives in component state, not Redux.
- **Offline and updates:** `public/sw.js` keeps the app's files, the map tiles that were looked at, and the last lists of stations. A new version is installed in the background and used from the next page load on. Pages that are open keep running the version they have and offer to reload; nothing is reloaded while somebody is filling in a form. `vite.config.ts` gives every build a `sw.js` of its own, which is how browsers notice.
- **Theming:** `src/theme/muiTheme.ts` gives MUI's own controls the app's look, through the `ThemeProvider` in `src/main.tsx`. The design tokens in `src/theme/theme.ts` (`UI`, purple→cyan brand gradient) are applied through the `sx` prop. The app is light-only.

## Project Structure

```
Charge_Finder_Frontend/
├─ index.html                # single #root mount, PWA manifest, SEO/OG meta
├─ vite.config.ts            # Vite + inline Vitest config (jsdom), dev port 3000, version of sw.js
├─ vercel.json               # Vercel: rewrites, caching, security headers
├─ public/                   # icons, manifest, offline page, sw.js (service worker)
├─ .env.example              # documents VITE_APP_BACKEND_URL, VITE_MAPTILER_KEY
└─ src/
   ├─ main.tsx               # app bootstrap: Provider + RouterProvider, SEO/Analytics
   ├─ api/                   # typed HTTP layer — client.ts (apiRequest<T>) + domain modules
   ├─ app/                   # Redux store.ts + typed hooks.ts
   ├─ components/            # shared UI: SEO, LanguageSwitcher/Card, Map/ (MapCanvas, …)
   ├─ features/              # Redux slice: auth
   ├─ forms/                 # zod schemas.ts — single validation source of truth
   ├─ hooks/                 # shared by several pages: location, cars, connection, updates, …
   ├─ i18n/                  # i18next setup + en/id locales (20 namespaces)
   ├─ layout/                # RootLayout.tsx — the in-app shell
   ├─ models/                # domain types (model.ts)
   ├─ pages/                 # one folder per screen (index.tsx + components/hooks/utils)
   ├─ router/                # route.ts (config) + guards.tsx
   ├─ theme/                 # theme.ts (design tokens), muiTheme.ts (MUI's controls)
   └─ utils/                 # distance, map, prices, session, time, …
```

Each page folder follows a consistent convention: `index.tsx` (container), local `components/` and `hooks/` (each with colocated `__tests__/`), plus `constants.ts`, `utils.ts`, and `*Route.ts` / `*Storage.ts` helpers.

## Getting Started

### Prerequisites
- Node.js 24 LTS (matches CI; 22.22.2+ also works)
- npm
- A running `Charge_Finder_Backend` instance for the API and WebSocket

### Environment variables

Copy `.env.example` to `.env` (or `.env.local`). The variables are Vite `VITE_`-prefixed and therefore exposed to the client.

| Name | Required? | Description | Default / example |
|---|---|---|---|
| `VITE_APP_BACKEND_URL` | Yes | Backend API base URL. Must include the `/api` prefix and have no trailing slash. Also used to derive the `ws`/`wss` charging socket URL. | `http://localhost:5000/api` |
| `VITE_MAPTILER_KEY` | No | MapTiler API key for map tiles. If empty, the map falls back to public OpenStreetMap tiles (dev-only per OSM's tile-usage policy). | *(empty → OSM tiles)* |
| `VITE_CONTACT_EMAIL` | No | Email address where people can reach whoever runs the app, shown in the corner of every map, and on `/terms` as the place to ask for a copy of your data or to have your account deleted. Required by the public routing server that the backend can use for distances (`ROUTING_URL`). | *(empty → not shown)* |

### Install

```bash
npm install
```

### Run in development

```bash
npm run dev
```

The dev server runs on **http://localhost:3000**.

### Build

```bash
npm run build
```

### Preview the production build

```bash
npm run preview
```

## Routes & Screens

Defined in `src/router/route.ts` via `createBrowserRouter`. All pages are lazy-loaded and share a `RouteError` error element.

### Main app shell (`/`, wrapped by `RootLayout`)

| Path | Screen | Auth |
|---|---|---|
| `/` | Map / home — Leaflet map, station list, filters; `?samples=1` for the sample stations | Public |
| `/station/:id` | Station detail — a real one: plugs, price, reports, the operator's app; a sample: live charging, tickets, reservations, reviews | Public |
| `/station/:id/route` | The way to a station, and guidance while driving | Public |
| `/route` | The same to a place that the trip planner passes on in the state, so that it is not in the address | Public |
| `/terms` | What people agree to, and what happens to their data. Changes together with what the app stores or passes on | Public |
| `/trip` | Trip planner and saved trips | `RequireAuth` |
| `/profile` | Profile (uses react-router `loader`/`action`) | `RequireAuth` |
| `/profile/cars/new` | Add car | `RequireAuth` |
| `/profile/cars/:carId/edit` | Edit car | `RequireAuth` |
| `/admin` | Admin dashboard — stats, stations that need a look, stations, users | `RequireAuth` + `RequireAdmin` |
| `/admin/stations/new` | Add station (map location picker) | `RequireAuth` + `RequireAdmin` |
| `/admin/stations/:stationId/edit` | Edit a sample station | `RequireAuth` + `RequireAdmin` |
| `/admin/users/new` | Add user | `RequireAuth` + `RequireAdmin` |
| `*` | Not found (404) inside the shell | Public |

### Standalone shells (outside `RootLayout`)

| Path | Screen | Guard |
|---|---|---|
| `/login` | Login. `?google=<reason>` says why somebody came back from Google without being signed in | `RedirectIfAuth` |
| `/login/google` | Finishes signing in with Google, and goes on. Only a page when there is something to say | Public |
| `/signup` | Signup | `RedirectIfAuth` |

**Guards** (`src/router/guards.tsx`): `RequireAuth` redirects unauthenticated users to `/login?next=<encoded path>` (with a one-shot post-logout redirect to `/`); `RedirectIfAuth` bounces authenticated users off login/signup using an open-redirect-safe `next` target; `RequireAdmin` requires `state.auth.role === "admin"`.

### How it talks to the backend

- **REST base URL:** `VITE_APP_BACKEND_URL` (expected to already include `/api`).
- **Representative endpoints:** `/auth/login`, `/auth/logout`, `/auth/session`, `/profile`, `/profile/update-profile`, `/profile/charging-history`, `/vehicles` (+ `/vehicles/:id`), `/trips` (+ `/trips/plan`), `/places/search`, `/places/at`, `/directions`, `/reservations`, `/stations` (list, `?kind=&lat=&lng=&radiusKm=`), `/stations/:id`, `/stations/start-charging`, `/stations/charging-progress`, `/stations/complete-charging`, `/stations/cancel-charging`, `/stations/request-ticket`, `/stations/:id/active-ticket`, `/stations/add-station`, `/stations/update-station`, `/stations/delete-station`, `/stations/:id/closed`, `/admin/station-issues`, `/admin/users` (+ `/admin/users/:userId`).
- **WebSocket:** `${ws|wss}://<backend host>/ws/charging-progress?stationId=<id>` for live charging progress.

## Testing

- **Framework:** Vitest 5 (globals enabled) in a **jsdom** environment, with `@testing-library/react` 16 and `@testing-library/jest-dom` 8.
- **Setup:** `src/setupTests.ts` loads jest-dom, initializes the shared i18next instance (so components using `useTranslation` need no per-test provider), and resets the language to `en` before each test.
- **Coverage:** more than 170 `*.test.ts(x)` files, colocated in `__tests__/` directories across `api`, `hooks`, `router`, `i18n`, `forms`, `app`, `components` (incl. `Map`), `layout`, `utils`, `features`, and every page and its subcomponents.

```bash
npm test            # watch mode
npm test -- --run   # single non-watch run (as CI does)
```

## Scripts

| Script | Command | Description |
|---|---|---|
| `dev` | `vite` | Start the dev server (port 3000) |
| `build` | `vite build` | Production build |
| `preview` | `vite preview` | Preview the production build locally |
| `typecheck` | `tsc --noEmit` | TypeScript type check (strict mode, tests included) |
| `lint` | `eslint .` | Run ESLint (flat config; not yet gated in CI) |
| `test` | `vitest` | Run the test suite (append `-- --run` for a single run) |

### Continuous integration

A single GitHub Actions workflow (`.github/workflows/unit-tests.yml`, **Unit Tests**) runs on pushes to `main` and all pull requests. On Node 24 it runs: `npm ci` → `npm run typecheck` → `npm test -- --run` → `npm run build`. Linting is intentionally not gated yet.

## Deployment

Deployment is handled by **Vercel** (there is no deploy GitHub Actions workflow). Configuration lives in `vercel.json`:

- SPA fallback rewrite `{"source": "/(.*)", "destination": "/"}` so all routes serve `index.html`.
- Caching: the files in `/assets/` have a new name in every version and may be kept for a year; `sw.js` and `manifest.json` are asked for again every time.
- Security headers on every page. The content security policy only lets through the app itself, its backend and the map tiles. With another backend address or other tiles, change them in `vercel.json` as well, or the browser blocks them (`src/__tests__/securityHeaders.test.ts` compares the tiles).
- Runtime analytics are provided by the `@vercel/analytics` and `@vercel/speed-insights` packages wired into `main.tsx`.

Set `VITE_APP_BACKEND_URL` (and optionally `VITE_MAPTILER_KEY`) as environment variables in the Vercel project so the built client points at your deployed `Charge_Finder_Backend`.
