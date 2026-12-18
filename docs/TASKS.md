# AIET Bus Tracking

> **Project:** AIET Bus Tracking

---

## Phase 0: Planning & Documentation
- [x] Create `docs/` foundation (`PRD.md`, `ARCHITECTURE.md`, `RULES.md`, `DESIGN.md`, `TASKS.md`, `MEMORY.md`)
- [x] Lock in AIET Bus Tracking product requirements, 2 login flows (Per-Bus Login & Student Login), Driver Details CRUD, multi-bus map scope, and free-tier tech stack

## Phase 1: Project Scaffolding & Services Setup
- [x] Initialize Next.js (JavaScript) project with ESLint and clean folder structure (`src/app`, `src/components`, `src/lib`)
- [x] Install dependencies (`leaflet`, `@supabase/supabase-js`, `firebase`, `firebase-admin`, `remotion`, `@remotion/player`, `lucide-react`) and configure `.env.example`
- [x] Configure Supabase project (Auth, PostgreSQL schema, Storage bucket for driver photos, RLS policies)
- [x] Configure Firebase Realtime Database (`/live_buses/{busId}` rules & client setup): project `aiet-bus-tracking`, RTDB in Singapore (`asia-southeast1`), locked rules with public read on `/live_buses` only, service account in `.env`
- [x] Push initial scaffold to GitHub and verify Vercel deployment pipeline — repo `avanthihackathon2026-lang/aiet-bus-tracking`, deployed at https://aiet-bus-tracking.vercel.app

## Phase 2: Database Schema & Seed Data (10 AIET Buses)
- [x] Create Supabase tables: `profiles`, `drivers` (standalone CRUD entity), `buses` (linked to per-bus auth user + fixed route), `stops`, `students`
- [x] Seed sample data for 10 AIET buses (with per-bus login accounts), fixed routes (`route_name`, `route_polyline`, ordered stops), drivers, and 120 assigned students
- [x] Build auth flow (`/login`) with role-based redirect (`/bus`, `/student`, `/drivers` for admin)

## Phase 3: Shared Map & Geo Engine
- [x] Build Leaflet map (`MapCanvas.jsx` + `LiveMap.jsx`) using Leaflet.js + OpenStreetMap (client-only with `ssr: false`)
- [x] Build bus marker + Driver & Fixed Route Details popup (Name, Photo, Phone, Bus Number, Route) and fixed route polyline highlight on click
- [x] Build boarding point pins showing a **customizable** popup of students boarding at that point (Name, Phone, Call)
- [x] Implement `src/lib/geo.js` (coordinate validation, Haversine distance, projection, live ETA calculation, stale timestamp check, demo drive simulator)

## Phase 4: Bus Trip Console (`/bus`) & Driver Details CRUD (`/drivers`)
- [x] Build Driver Details CRUD (`/drivers` + `DriverCrudPanel.jsx`): Create, Read, Update, Delete drivers (Name, Photo, Phone, Licence, Active) and assign a fixed driver to a bus; role rules (admin any bus, bus account own bus only)
- [x] Implement Trip Controls with **Start Trip** / **Demo drive** / **End Trip** and **3-second** telemetry broadcast (server API → Firebase RTDB → local fallback channel)
- [x] Implement core **Final Student List** of all members on website with search, Boarding Stop, and Phone `tel:` call button
- [x] Connect bus console map view with fixed route line, boarding point pins (customizable student info on pin click), and live bus marker

## Phase 5: Student Dashboard (`/student`) & 10-Bus Fleet View (`/fleet`)
- [x] Build Student Dashboard highlighting the student's assigned bus via live subscription with a toggle to view all live buses
- [x] Build ETA hero showing live arrival estimate (*"Bus will reach your stop in X minutes"*) with idle / live / stale / trip-ended states
- [x] Add Driver & Fixed Route Details card/popup on bus click (Name, Photo, Phone, Bus Number, Fixed Route + route polyline)
- [x] Build `/fleet` view rendering all 10 live buses, fixed routes, and boarding point pins on one OpenStreetMap

## Phase 6: Testing, Polish & Deployment
- [x] Automated route checks via Chrome DevTools Protocol (`scripts/checks/check-*.mjs`): login, auth guards, bus, student, fleet, drivers, mobile
- [x] Verify RLS & access boundaries for bus vs. student vs. admin (`scripts/verify-rls.mjs`)
- [x] Production build (`npm run build`)
- [x] Create Firebase Realtime Database + rules + service account; verify `/api/live-buses` writes to RTDB (`scripts/checks/check-firebase.mjs`)
- [ ] Test 3-second GPS updates on real mobile browsers (Android Chrome / iOS Safari) and handle permission/offline states
- [x] Deploy final MVP to Vercel and verify production environment variables (`https://aiet-bus-tracking.vercel.app`; `serverWriterConfigured: true`, auth + live driver→student/fleet flows verified)

## Future Scope (v2 Backlog)
- [ ] Push notification when bus is 5 minutes away from student's stop
- [ ] Auto-attendance on student boarding
- [ ] Parent login to track their child's bus
