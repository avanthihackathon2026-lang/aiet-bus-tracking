# AIET Bus Tracking — Build Progress

> Step-by-step log of what is done, what is in progress, and what comes next.
> Legend: ✅ done · 🔄 in progress · ⏳ pending · ⚠️ needs attention

Last updated: 2026-12-18

---

## Phase 1 — Accounts & Cloud Projects

| Step | Status | Notes |
| --- | --- | --- |
| Owner Gmail + GitHub + Vercel accounts | ✅ | GitHub `avanthihackathon2026-lang`, Vercel Hobby (via GitHub) |
| Supabase project `aiet-bus-tracking` (Mumbai `ap-south-1`) | ✅ | Healthy / Nano · ref `wpgflgxdildvycxhexsb` |
| Supabase API keys in `.env` | ✅ | URL, anon key, service-role key (git-ignored) |
| Firebase project `aiet-bus-tracking` + web app | ✅ | Web config captured in `.env`; Spark plan |
| Firebase Realtime Database (`/live_buses`) + rules | ⏳ | Pending console setup; app uses the local live channel until configured |
| Firebase service account (server writer) | ⏳ | Pending; `/api/live-buses` returns 503 until configured (client falls back) |
| GitHub repository + first push | ⏳ | Workspace is not a git repo yet; do after local demo sign-off |
| Vercel project + env vars + deploy | ⏳ | After GitHub push |

## Phase 2 — Foundation

| Step | Status | Notes |
| --- | --- | --- |
| Docs written (`PRD`, `ARCHITECTURE`, `DESIGN`, `RULES`, `TASKS`, `PLAN`, `MEMORY`) | ✅ | Product renamed to **AIET Bus Tracking** everywhere; architecture synced to as-built code |
| Next.js 16.5.3 scaffold (JavaScript, App Router) | ✅ | `next.config.mjs` (incl. `reactStrictMode: false` for Remotion), `eslint.config.mjs`, `jsconfig.json` |
| Dependencies installed | ✅ | next, react, supabase-js, firebase, firebase-admin, leaflet, lucide-react, remotion, @remotion/player, pg (dev) |
| `.env` / `.env.example` / `.gitignore` | ✅ | Secrets only in git-ignored `.env`; `.env.example` has no secrets |
| Design tokens & global CSS | ✅ | `src/styles/globals.css` (blue/green/amber/red, 20px cards, 12px controls, 44px touch targets) |
| Seed data + OSRM road polylines | ✅ | `scripts/build-seed.mjs` → 10 buses, 10 drivers, 81 stops, 120 students, 4,948 route points |
| OpenMoji SVGs in `public/openmoji/` | ✅ | 10 icons |
| unDraw SVGs in `public/illustrations/` | ✅ | 8 illustrations |
| Asset attribution (`public/ATTRIBUTION.md`) | ✅ | OpenMoji, unDraw, Lucide, Remotion, Leaflet/OSM, fonts |

## Phase 3 — Core Services

| Step | Status | Notes |
| --- | --- | --- |
| Supabase browser client + preview fallback | ✅ | `src/lib/supabaseClient.js` — tab-scoped `sessionStorage` auth |
| Firebase RTDB client | ✅ | `src/lib/firebaseClient.js` (auto-detects config; inert until keys added) |
| Shared geo / ETA helpers | ✅ | `src/lib/geo.js` (Haversine, projection, ETA, statuses, demo simulator) |
| Live bus service (API → RTDB → local channel) | ✅ | `src/lib/liveBusService.js`; local channel = `localStorage` + `BroadcastChannel` |
| Auth service + AuthProvider | ✅ | `src/lib/authService.js`, `src/components/providers/AuthProvider.jsx` (multi-tab as different roles) |
| Data service (Supabase + preview) | ✅ | `src/lib/dataService.js` (buses, stops, students, drivers CRUD, `setDriverBusAssignment`, photo upload) |
| `/api/live-buses` server route | ✅ | GET status + POST JWT/ownership validation; returns 503 without Firebase Admin config (verified) |

## Phase 4 — Login & Demo-First App

| Step | Status | Notes |
| --- | --- | --- |
| Remotion route-loop composition + Player | ✅ | `src/remotion/RouteLoop.jsx`, `src/components/login/RouteAnimationPlayer.jsx` |
| Global layout + fonts (Plus Jakarta Sans, JetBrains Mono) | ✅ | `src/app/layout.js`, `data-scroll-behavior="smooth"` |
| Login page (`/login`) with role routing + demo quick-fill | ✅ | Verified desktop + mobile (`check-login*.mjs`) |
| Role-based route guards | ✅ | `RequireAuth` (`bus`, `student`, `admin`) |
| Bus Trip Console (`/bus`) | ✅ | Verified desktop + mobile (`check-bus.mjs`, `check-mobile.mjs`) |
| Student Dashboard (`/student`) | ✅ | Verified idle/live/ended/stale (`check-student.mjs`) |
| Fleet Map (`/fleet`) | ✅ | Verified desktop/laptop/mobile (`check-fleet.mjs`) |
| Driver Details CRUD (`/drivers`) | ✅ | Verified admin + bus role + mobile (`check-drivers.mjs`) with real Supabase RLS |
| Auth redirects + API fallback | ✅ | `check-auth.mjs` (admin/bus01/student01, guards, sign-out, GET/POST 503) |
| Lint (`npx eslint src`) | ✅ | 0 errors |
| Production build (`npm run build`) | 🔄 | Run before deploy |

## Phase 5 — Database (Supabase)

| Step | Status | Notes |
| --- | --- | --- |
| SQL schema (`profiles`, `drivers`, `buses`, `stops`, `students`) + grants + RLS | ✅ | `supabase/schema.sql`; applied to project |
| Storage bucket `driver-photos` + policies | ✅ | Public bucket, 4 MB limit; upload via `uploadDriverPhoto` |
| Auth users (10 bus, 10 student, 1 admin) | ✅ | `bus01..10@`, `student01..10@`, `admin@aietbustracking.app` — demo password `AietBus@2026` |
| Seed buses / drivers / stops / students | ✅ | Loaded from `scripts/seed-data.json` |
| RLS verification | ✅ | `node scripts/verify-rls.mjs` passes for all role boundaries |

## Phase 6 — Live Demo Features

| Step | Status | Notes |
| --- | --- | --- |
| Leaflet map components (client-only, `ssr: false`) | ✅ | `LiveMap.jsx` → `MapCanvas.jsx`: buses, stop pins, routes, popups, highlight |
| Bus Trip Console (`/bus`) | ✅ | Start Trip / Demo drive, live pill, GPS status, map, Final Student List + call |
| Student Dashboard (`/student`) | ✅ | ETA hero, My Bus / All Buses toggle, driver popup, route stops, call |
| Fleet Map (`/fleet`) | ✅ | KPIs (live / stale / not started), bus list, detail panel, all-pins toggle |
| Driver Details CRUD (`/drivers`) | ✅ | KPIs, bus roster, driver directory (search/filter), add/edit/assign/delete modals, photo URL/upload |
| Driver model: one fixed bus per driver | ✅ | Reassigning releases old bus; delete leaves bus "Needs a driver"; bus role locked to own bus |
| End-to-end live demo (driver → student/fleet) | ✅ | Two windows as different roles; demo drive moves marker + ETA; End Trip; stale >30 s |
| Real-device GPS (phone browser geolocation) | ⏳ | Requires manual test on a phone after deploy |
| Firebase RTDB live path | ⏳ | Pending Firebase RTDB + service account; local channel is the active transport today |

## Phase 7 — Production

| Step | Status | Notes |
| --- | --- | --- |
| Firebase RTDB + rules + service account key in `.env` + Vercel | ⏳ | Next after local sign-off |
| README (setup, demo accounts, scripts, attribution) | ⏳ | |
| GitHub repository + push | ⏳ | |
| Vercel project + production env vars + deploy | ⏳ | |
| Production verification (login + live demo on deployed URL) | ⏳ | |

---

## Next Up

1. Create Firebase Realtime Database + rules + service account, wire keys into `.env` (and Vercel later), verify `/api/live-buses` POST writes to RTDB.
2. Add `README.md`, run production build, clean temporary scripts.
3. Create GitHub repo, push, import into Vercel, add env vars, deploy and verify production.
