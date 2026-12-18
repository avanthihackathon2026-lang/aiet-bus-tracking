# AIET Bus Tracking

Live college bus tracking for **Avanthi Institute of Engineering and Technology, Tagarapuvalasa** (AIET), Visakhapatnam — a per-bus Trip Console for drivers, a live ETA dashboard for students, an all-buses fleet map, and Driver Details CRUD for the transport office.

**Live app:** https://aiet-bus-tracking.vercel.app · **Repo:** https://github.com/avanthihackathon2026-lang/aiet-bus-tracking

## What it does

| Route | Who it's for | What it does |
| --- | --- | --- |
| `/login` | Everyone | Email + password sign-in with role routing, demo account quick-fill, and a Remotion route animation |
| `/bus` | `bus` account | Start Trip (real browser GPS) or Demo drive, 3-second live broadcast, map with fixed route + boarding pins, Final Student List with `Call` links |
| `/student` | `student` account | Live arrival estimate (*"Bus will reach your stop in X minutes"*), My Bus / All Buses map toggle, driver & route details, route stops |
| `/fleet` | Any signed-in user | All 10 AIET buses on one OpenStreetMap with live / signal-lost / not-started KPIs, bus list, and detail panel |
| `/drivers` | `bus` (own bus only) + `admin` | Driver Details CRUD with search/filter, driver photos, fixed bus assignment, and role rules |

Live GPS updates flow every **3 seconds** through:

1. `POST /api/live-buses` — verifies the Supabase session + bus ownership, then writes `/live_buses/{busId}` with the Firebase Admin SDK.
2. Direct Firebase Realtime Database client write (fallback when the server writer is unavailable; RTDB rules deny anonymous writes, so this normally stays unused).
3. Local fallback channel (`localStorage` + `BroadcastChannel`) as a last-resort preview/offline mode.

## Tech stack

- **Next.js 16 (App Router, JavaScript)** + React 19, plain CSS Modules, `lucide-react` icons
- **Supabase** — Auth, PostgreSQL (`profiles`, `drivers`, `buses`, `stops`, `students`) with Row Level Security, Storage bucket `driver-photos`
- **Firebase Realtime Database** — `/live_buses/{busId}` telemetry only (3-second updates)
- **Leaflet.js + OpenStreetMap** — free maps, no paid SDK keys
- **Remotion** — login route preview animation
- **OpenMoji** + **unDraw** — SVGs in `public/` (see [public/ATTRIBUTION.md](public/ATTRIBUTION.md))

## Getting started locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in the values:

   | Variable | Used by | Notes |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | Public Supabase project values |
   | `SUPABASE_SERVICE_ROLE_KEY` | Seed/verify scripts only | Never exposed to the browser |
   | `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF` | Schema/seed scripts only | Direct Postgres connection for `supabase/schema.sql` |
   | `NEXT_PUBLIC_FIREBASE_*` | Browser | Firebase web app config, including `NEXT_PUBLIC_FIREBASE_DATABASE_URL` (Singapore RTDB) |
   | `FIREBASE_SERVICE_ACCOUNT_KEY` | Server (`/api/live-buses`) | Service-account JSON on one line; without it the API returns `503` and the client falls back |

   The app runs in **preview mode** with local demo data if Supabase keys are absent.

3. Apply the database schema and seed data (first-time setup or reset):

   ```bash
   node scripts/seed-supabase.mjs
   node scripts/verify-rls.mjs
   ```

4. Start the dev server:

   ```bash
   npm run dev
   ```

   Open http://localhost:3000 (the automated checks assume http://localhost:3100 — run `npx next dev -p 3100` to use them as-is).

## Demo accounts

All seeded demo accounts use the password **`AietBus@2026`** (demo data only).

| Role | Email | Landing page |
| --- | --- | --- |
| Admin / transport office | `admin@aietbustracking.app` | `/drivers` |
| Bus driver (AIET-01 … AIET-10) | `bus01@aietbustracking.app` … `bus10@aietbustracking.app` | `/bus` |
| Student | `student01@aietbustracking.app` … `student10@aietbustracking.app` | `/student` |

Sessions are tab-scoped (`sessionStorage`), so you can sign in as a driver in one tab/window and a student or admin in another to watch live updates side by side.

## Try the live demo

1. Sign in as `bus04@aietbustracking.app` → click **Demo drive** in the Trip Console.
2. In a second tab, sign in as `student01@aietbustracking.app` (or open `/fleet`) and watch the bus marker move and the ETA update every 3 seconds.
3. Click **End Trip** to stop broadcasting.
4. Sign in as `admin@aietbustracking.app` to manage drivers and fixed bus assignments on `/drivers`.

## Project structure

```text
docs/                      PRD, architecture, design system, rules, tasks, memory, progress
public/                    OpenMoji + unDraw SVGs, ATTRIBUTION.md
scripts/
  build-seed.mjs           Builds routes + seed data (OSRM polylines) → seed-data.json, demoSeed.js
  seed-supabase.mjs        Applies schema, creates auth users, seeds tables
  verify-rls.mjs           Verifies auth + RLS boundaries with the anon key
  check-db.mjs             Quick Postgres row counts
  cdp.mjs                  Zero-dependency Chrome DevTools Protocol helper
  checks/check-*.mjs       End-to-end UI checks (login, auth, bus, student, fleet, drivers, mobile)
supabase/schema.sql        Tables, grants, RLS policies, storage bucket policies
src/
  app/                     Routes: login, bus, drivers, student, fleet, api/live-buses
  components/              auth, bus, drivers, fleet, login, map, providers, student, ui
  lib/                     supabaseClient, firebaseClient, authService, dataService,
                           liveBusService, geo, mapUtils, constants, format, demoSeed
  remotion/RouteLoop.jsx   Remotion composition for the login preview
  styles/globals.css       Design tokens + shared utility classes
```

## Checks

With the dev server running on port `3100` and Google Chrome installed:

```bash
node scripts/checks/check-login.mjs
node scripts/checks/check-login-mobile.mjs
node scripts/checks/check-auth.mjs
node scripts/checks/check-firebase.mjs   # real RTDB path; run with: node --env-file=.env scripts/checks/check-firebase.mjs
node scripts/checks/check-bus.mjs
node scripts/checks/check-student.mjs
node scripts/checks/check-fleet.mjs
node scripts/checks/check-drivers.mjs
node scripts/checks/check-mobile.mjs
```

Run the browser checks one at a time (they share one headless Chrome debugging port). `check-drivers.mjs` and `check-auth.mjs` sign in with the seeded accounts against the real Supabase project (`check-drivers.mjs` creates/renames/deletes temporary test drivers and restores the initial bus mapping as it goes). `check-firebase.mjs` verifies the live GPS API against the real Firebase RTDB and removes its test frame.

`check-bus.mjs`, `check-student.mjs`, `check-fleet.mjs`, `check-mobile.mjs`, and `check-auth.mjs` need the `NEXT_PUBLIC_FIREBASE_*` and `FIREBASE_SERVICE_ACCOUNT_KEY` variables from `.env` (they read/write RTDB test frames with the service account and clean up after themselves).

## Deployment notes (Vercel)

- Import the GitHub repository into Vercel (framework preset: Next.js).
- Add the variables from `.env.example` in **Project → Settings → Environment Variables**; `.env` is git-ignored.
- `FIREBASE_SERVICE_ACCOUNT_KEY` is server-only and must be added to Vercel for the secure GPS API path.
- Keep the Supabase Storage bucket `driver-photos` public and the RLS policies from `supabase/schema.sql` in place.
- Firebase RTDB (`asia-southeast1`) rules: whole tree locked (`".read": false`, `".write": false`) except `live_buses` with `".read": true`, `".write": false`. Never allow anonymous writes — the Admin SDK in `/api/live-buses` bypasses rules securely.
- Add `FIREBASE_SERVICE_ACCOUNT_KEY` as a single-line JSON value to Vercel (it contains `\n` escapes inside `private_key`) and restart/redeploy after changing env vars.

## Attribution

Third-party icons, illustrations, map tiles, fonts, and open-source libraries are credited in [public/ATTRIBUTION.md](public/ATTRIBUTION.md).
