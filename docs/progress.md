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
| Firebase Realtime Database (`/live_buses`) + rules | ✅ | RTDB in Singapore (`asia-southeast1`); rules lock the tree except public read on `/live_buses`; anonymous writes denied (401) |
| Firebase service account (server writer) | ✅ | `FIREBASE_SERVICE_ACCOUNT_KEY` in `.env` + Vercel; `/api/live-buses` reports `serverWriterConfigured: true` and writes with the Admin SDK |
| GitHub repository + first push | ✅ | Public repo `avanthihackathon2026-lang/aiet-bus-tracking`; `main` pushed |
| Vercel project + env vars + deploy | ✅ | `aiet-bus-tracking` on Vercel Hobby → https://aiet-bus-tracking.vercel.app |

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
| Firebase RTDB client | ✅ | `src/lib/firebaseClient.js` (configured with web app keys + RTDB URL from env) |
| Shared geo / ETA helpers | ✅ | `src/lib/geo.js` (Haversine, projection, ETA, statuses, demo simulator) |
| Live bus service (API → RTDB → local channel) | ✅ | `src/lib/liveBusService.js`; local channel = `localStorage` + `BroadcastChannel` |
| Auth service + AuthProvider | ✅ | `src/lib/authService.js`, `src/components/providers/AuthProvider.jsx` (multi-tab as different roles) |
| Data service (Supabase + preview) | ✅ | `src/lib/dataService.js` (buses, stops, students, drivers CRUD, `setDriverBusAssignment`, photo upload) |
| `/api/live-buses` server route | ✅ | GET status + POST JWT/ownership validation; live Admin SDK writes verified (`check-firebase.mjs`, `check-auth.mjs`) |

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
| Production build (`npm run build`) | ✅ | Passed on Next.js 16.5.3 (9 routes, `/api/live-buses` dynamic) |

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
| Firebase RTDB live path | ✅ | Real RTDB verified end to end: bus session → `/api/live-buses` → Admin SDK → public read; direct anonymous RTDB writes denied |
| Bus Console footer cleanup | ✅ | Removed backend transport labels ("Secure live channel · Firebase Realtime Database", etc.) from the driver UI; status now shows only trip state + last-sent time |
| Campus identity highlight | ✅ | "Avanthi Institute of Engineering and Technology, Tagarapuvalasa" shown in a highlighted campus card on the login page (desktop brand panel + mobile) and a campus ribbon on interior pages; login route-preview caption removed |

## Phase 7 — Production

| Step | Status | Notes |
| --- | --- | --- |
| Firebase RTDB + rules + service account key in `.env` + Vercel | ✅ | RTDB Singapore; rules lock all except public read on `/live_buses`; env vars set for Production + Preview |
| README (setup, demo accounts, scripts, attribution) | ✅ | `README.md` covers stack, env vars, checks, attribution; `public/ATTRIBUTION.md` lists assets |
| GitHub repository + push | ✅ | `avanthihackathon2026-lang/aiet-bus-tracking` (`main`) |
| Vercel project + production env vars + deploy | ✅ | Project `aiet-bus-tracking` (Hobby); GitHub integration auto-deploys `main` |
| Production verification (login + live demo on deployed URL) | ✅ | https://aiet-bus-tracking.vercel.app — auth/route guards (`check-auth.mjs`), driver→student live ETA + RTDB frames (`check-student.mjs`), fleet + admin live view (`check-fleet.mjs`) |

---

## Next Up

1. Manual real-phone test of **Start Trip** (browser geolocation permission, GPS accuracy, screen-lock behaviour) on Android Chrome / iOS Safari against the production URL.
2. Optional polish: custom domain, PWA/install prompt, wake-lock guidance for drivers, production analytics (Vercel Speed Insights).
