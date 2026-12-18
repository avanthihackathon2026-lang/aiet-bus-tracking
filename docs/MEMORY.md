# AIET Bus Tracking

> Persistent log of decisions, assumptions, and technical notes across sessions.

---

## Decision Log
| Date | Decision | Rationale | Status |
| :--- | :--- | :--- | :--- |
| 2026-12-18 | Initialized `docs/` planning suite | Establish clear product, architecture, design, rules, and task tracking before coding. | Active |
| 2026-12-18 | Project name **AIET Bus Tracking** (renamed from earlier working title; no other product name is used anywhere) (multi-bus fleet: 10 AIET buses, scalable) | Supports tracking any number of buses simultaneously on one OpenStreetMap while giving students quick focus + ETA on their assigned bus. | Active |
| 2026-12-18 | Chose **Next.js (JavaScript)** + **Vercel** + **GitHub** | Fast web development, mobile-friendly, zero-cost hosting on Vercel. | Active |
| 2026-12-18 | Hybrid data layer: **Supabase** (Auth + Relational DB + Driver Photos) + **Firebase Realtime Database** (3s live GPS) | Supabase handles structured queries, auth, and relations cleanly; Firebase RTDB excels at low-latency 3-second coordinate streams on free tier. | Active |
| 2026-12-18 | Map via **Leaflet.js + OpenStreetMap** + **Browser Geolocation API** | 100% free with no paid Google Maps API keys or billing risk. | Active |
| 2026-12-18 | Fixed routes per bus (`route_name`, `route_polyline`, ordered `stops`) shown on bus click | Each AIET bus follows a fixed route; clicking any bus displays driver details + route name and draws its fixed route on the map. | Active |
| 2026-12-18 | Per-bus login accounts (`role: 'bus'`) + fixed driver per bus + **Driver Details CRUD** | Drivers are fixed per bus for zero-friction daily trips (just log in with bus credentials & click Start Trip from source); decoupling `drivers` from `auth.users` enables Driver CRUD for rare cases (e.g., driver resignation or contact update) without changing bus logins. | Active |
| 2026-12-18 | Map plots **Boarding Point Pins** only; **Final Student List** on website + **customizable student info on Boarding Point Pin click** | The full Student List of all members is core on the website; the map stays clean with one pin per boarding point, and clicking a boarding point pin to open student info for that stop is a customizable extra feature. | Active |
| 2026-12-18 | Removed `Waiting / Boarded` status tracking | Keeps the Bus Console and student schema simpler—students are listed with Name, Boarding Stop, and Phone (`Call`) without manual status toggling. | Active |
| 2026-12-18 | **One fixed bus per driver** (reassigning frees the old bus); deleting a driver leaves the bus `Needs a driver` (`ON DELETE SET NULL`) | Matches the "fixed driver per bus" product model; prevents one driver appearing on two buses. Bus-role accounts can only change the fixed driver on their own bus; admin can move any driver. | Active |
| 2026-12-18 | Live GPS transport order: `POST /api/live-buses` (Supabase JWT + bus ownership check, Firebase Admin write) → direct Firebase RTDB client write → local fallback channel (`localStorage` + `BroadcastChannel`) | Keeps Firebase credentials server-side where possible; app still demos live driver → student updates before Firebase RTDB exists. | Active |
| 2026-12-18 | Tab-scoped auth sessions (`sessionStorage`) + "new window" test sessions | Lets the local demo run driver, student, and admin side-by-side in separate tabs/windows on one browser; normal Supabase persistence can be revisited for production if desired. | Active |
| 2026-12-18 | `reactStrictMode: false` + `initiallyMuted` on the Remotion `<Player>` | Remotion Player route animation autoplays reliably in dev with Next.js 16. | Active |
| 2026-12-18 | Supabase tables need explicit `GRANT`s for `authenticated` (and `service_role`); browser app uses admin login + anon key for Driver CRUD; server checks RLS via `scripts/verify-rls.mjs` | New Supabase projects do not expose `public` tables to API roles by default (`42501 permission denied`), so `schema.sql` grants privileges and RLS policies enforce role boundaries. | Active |
| 2026-12-18 | Postgres pooler host is `aws-1-ap-south-1.pooler.supabase.com:5432` (user `postgres.<ref>`); `aws-0-...` fails `ENOTFOUND` | Supabase moved new Mumbai projects to the `aws-1` pooler host. | Active |

## Key Implementation Notes & Open Questions
1. **Boarding Point Pins & Final Student List:** The **Final Student List** of all members assigned to the bus is always available on the website. On OpenStreetMap, only **Boarding Point (Stop) Pins** are shown along each fixed route (no separate pin per student); clicking a boarding point pin opens student details for that stop.
2. **Driver Photo Storage:** Driver photos live in the public Supabase Storage bucket `driver-photos` (4 MB limit); the Add/Edit Driver modal accepts an image URL or an upload. Preview mode falls back to `data:` URLs / initials.
3. **Auth Bridge (Supabase -> Firebase RTDB):** Authentication lives in Supabase while live coordinates go to Firebase RTDB. The Next.js route `/api/live-buses` verifies the Supabase JWT and bus ownership, then writes with the Firebase Admin SDK when `FIREBASE_SERVICE_ACCOUNT_KEY` + `NEXT_PUBLIC_FIREBASE_DATABASE_URL` are configured; otherwise it returns 503 and the client falls back to the direct RTDB write (when Firebase web config exists) and then the local channel.
4. **Browser Geolocation in Background:** Mobile browsers throttle `navigator.geolocation` when the screen locks or the tab is backgrounded. The Bus Console includes guidance for drivers to keep the page open; Wake Lock API can be added as a progressive enhancement.
5. **Map Architecture:** `LiveMap.jsx` loads `MapCanvas.jsx` dynamically (`ssr: false`). Layer groups keep bus markers, stop pins, route lines, and highlights independent so marker clicks update selection without tearing down the map/popup.
6. **RLS Summary:** Every authenticated user can read buses/drivers/stops/students (joined views); `bus` and `admin` can create/edit/delete drivers; a `bus` account can update only its own bus row; `admin` manages all buses. Verified with `node scripts/verify-rls.mjs`.

