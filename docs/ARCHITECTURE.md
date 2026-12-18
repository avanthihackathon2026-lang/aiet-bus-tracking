# AIET Bus Tracking

> **Tagline:** *AIET Bus Tracking*  
> **Status:** Stack Finalized (v1.0 MVP)

---

## 1. High-Level System Architecture

AIET Bus Tracking uses a **dual-database hybrid architecture** tailored for free-tier real-time performance:
- **Supabase (PostgreSQL + Auth + Storage):** Source of truth for authentication (per-bus logins & student logins), user roles (`bus`, `student`, `admin`), buses (10+ AIET buses with fixed routes), CRUD-managed drivers (including profile photos), students, and boarding stops.
- **Firebase Realtime Database:** High-frequency ephemeral telemetry store for live bus GPS coordinates (`lat`, `lng`, `speed`, `heading`, `updatedAt`, `isLive`), updated every **3 seconds**.

```
┌─────────────────────────┐          3s GPS (Browser Geolocation API)          ┌───────────────────────────────┐
│  Driver via Bus Login   │ ─────────────────────────────────────────────────▶ │  Firebase Realtime Database   │
│  (Next.js Bus Console)  │                                                    │  /live_buses/{busId}          │
└───────────┬─────────────┘                                                    └───────────────┬───────────────┘
            │                                                                                  │
            │ Auth + Student List +                                                            │ Real-time
            │ Auth + Bus/Stop + Student List                                                 │ onValue() stream
            ▼                                                                                  ▼
┌─────────────────────────┐          Assigned Bus + Driver + Stop Data         ┌───────────────────────────────┐
│        Supabase         │ ◀───────────────────────────────────────────────── │        Student Browser        │
│ Auth + Postgres + Photo │                                                    │   (Next.js Student View)      │
└─────────────────────────┘                                                    └───────────────────────────────┘
                                                                                               │
                                                                                               ▼
                                                                               ┌───────────────────────────────┐
                                                                               │  Leaflet.js + OpenStreetMap   │
                                                                               │(Live Bus + Boarding Pins+ETA) │
                                                                               └───────────────────────────────┘
```

## 2. Technology Stack
| Layer | Choice | Purpose |
| :--- | :--- | :--- |
| **Frontend Framework** | **Next.js** (HTML, CSS, JavaScript) | App routing, Driver & Student dashboards, UI |
| **Maps & Visualization** | **Leaflet.js + OpenStreetMap** | Free interactive map, custom bus/student markers, popups |
| **Location Capture** | **Browser Geolocation API** | Captures driver `latitude`, `longitude`, `speed`, `heading` |
| **Auth & Core DB** | **Supabase** (Auth, PostgreSQL, Storage) | Logins, Buses, Drivers (+ photos), Students, Stops |
| **Live GPS Stream** | **Firebase Realtime Database** | Sub-second sync of live bus coordinates every 3 seconds |
| **Code Management** | **GitHub** | Version control and CI integration |
| **Hosting** | **Vercel** | Production hosting and preview deployments |

## 3. Data Model

### A. Supabase (PostgreSQL)
- **`profiles`** (for authenticated accounts)
  - `id` (uuid, PK, references `auth.users`)
  - `role` (`'bus' | 'student' | 'admin'`)
  - `full_name` (text)
  - `phone` (text, optional for bus accounts)
  - `created_at` (timestamptz)
- **`drivers`** (Standalone CRUD entity — decoupled from `auth.users`)
  - `id` (uuid PK, `gen_random_uuid()`)
  - `full_name` (text)
  - `phone` (text)
  - `photo_url` (text — Supabase Storage or public URL)
  - `license_number` (text, optional)
  - `is_active` (boolean, default `true`)
  - `created_at`, `updated_at` (timestamptz)
- **`buses`** (10+ AIET buses, each with its own login credentials & fixed route)
  - `id` (text PK, e.g., `bus-01` .. `bus-10`)
  - `auth_user_id` (uuid, unique, references `auth.users` — per-bus login account)
  - `bus_number` (text, e.g., `"AIET-01"`)
  - `route_name` (text, e.g., `"Route 1: Campus - City Center"`)
  - `route_label` (text, short area label shown in the UI, e.g., `"City Center"`)
  - `route_polyline` (jsonb — fixed array of `[lat, lng]` coordinates defining the bus's fixed route path on Leaflet)
  - `driver_id` (uuid, nullable, references `drivers.id` ON DELETE SET NULL — one fixed driver per bus at a time)
  - `updated_at` (timestamptz)
- **`stops`**
  - `id` (uuid PK)
  - `bus_id` (references `buses.id` ON DELETE CASCADE)
  - `name` (text)
  - `lat`, `lng` (double precision)
  - `sequence_order` (int)
- **`students`**
  - `id` (uuid PK)
  - `auth_user_id` (uuid, unique, references `auth.users`)
  - `full_name`, `phone`, `roll_number` (text)
  - `bus_id` (references `buses.id`)
  - `stop_id` (references `stops.id`)
  - `created_at`, `updated_at` (timestamptz)

RLS essentials: every authenticated user can read buses/drivers/stops; `bus` and `admin` accounts manage `drivers` (CRUD); a `bus` account can update only its own bus row (driver reassignment); `admin` manages all buses; a student can read only their own `students` row. A signup trigger (`handle_new_user`) creates the `profiles` row. Driver photos live in the public Supabase Storage bucket `driver-photos` (4 MB limit).

### B. Firebase Realtime Database
Path: `/live_buses/{busId}` (active telemetry frame)
```json
{
  "busId": "bus-04",
  "busNumber": "AIET-04",
  "isLive": true,
  "lat": 17.79,
  "lng": 83.37,
  "speed": 26,
  "heading": 120,
  "updatedAt": 1797536489000,
  "source": "gps"
}
```
`source` is `"gps"` for real browser geolocation, `"demo"` for the built-in demo drive simulator. Driver metadata is always joined from Supabase `drivers` via `buses.driver_id` (not stored in RTDB).

**Deployment:** Firebase project `aiet-bus-tracking` (Spark plan), Realtime Database in Singapore (`asia-southeast1`), URL `https://aiet-bus-tracking-default-rtdb.asia-southeast1.firebasedatabase.app`. Security rules lock the whole tree except **public read on `/live_buses`**; anonymous writes are denied (`401`), so every write goes through the Firebase Admin SDK in `/api/live-buses` (which verifies the caller's Supabase JWT + bus ownership first).

**Local fallback channel:** when Firebase keys/database URL are absent or an RTDB write fails, `src/lib/liveBusService.js` transparently uses the same payload shape in `localStorage` (`aiet.live_buses.v1`) + a `BroadcastChannel("aiet-live-buses")`, so two tabs (driver → student/fleet) still update live every 3 s in the local demo.

*(Map renders **Boarding Point Pins** from Supabase `stops` joined with students assigned to each stop—keeping the map clean with one pin per boarding point rather than per student.)*

## 4. Core Runtime Flows

### 1. Bus Login, Driver CRUD & 3-Second Trip Broadcast
1. Driver logs in with **bus credentials** via Supabase Auth -> routed to `/bus` (Bus Trip Console).
2. App fetches the bus record (`bus_number`, fixed `route_name` & `route_polyline`, fixed assigned `driver` details) and assigned students (with boarding stops) from Supabase.
3. For rare cases (e.g., if a driver resigns or details change), **Driver Details CRUD** (`/drivers`) lets `bus` (own bus only) and `admin` accounts create, view, edit, or delete driver records, upload photos, and swap the fixed driver on a bus without changing bus login credentials. A driver can be fixed to at most one bus: assigning them to another bus releases the previous bus first.
4. At the source stop, driver simply clicks **Start Trip** (or **Demo drive** to simulate the route for the local demo):
   - Requests `navigator.geolocation` permission for real trips.
   - Starts a **3-second** broadcast loop (`watchPosition` + 3s throttled write / `setInterval` fallback).
   - Writes `{ busId, busNumber, lat, lng, speed, heading, isLive: true, updatedAt, source }` to `/live_buses/{busId}`. Transport order: `POST /api/live-buses` (server verifies the Supabase JWT + bus ownership and writes with the Firebase Admin SDK) → direct Firebase RTDB client write → local channel fallback.
5. Driver views the **Final Student List** of all assigned members right on the website and can tap **Call** (`tel:<phone>`). On the map, only **boarding point pins** are plotted; as a customizable map feature, clicking a boarding point pin opens the student details for that specific stop.
6. Driver clicks **End Trip** -> publishes `isLive: false` and stops geolocation tracking.

### 2. Student Live Tracking & ETA
1. Student logs in via Supabase Auth -> routed to `/student`.
2. App fetches the student's assigned bus, boarding `stop` (`lat`, `lng`, `name`), and `driver` details (`full_name`, `phone`, `photo_url`, `bus_number`) from Supabase.
3. App subscribes to live telemetry (`/live_buses/{busId}` in Firebase RTDB, or the local fallback channel) via `onValue` / `BroadcastChannel`.
4. Whenever coordinates update:
   - Leaflet smoothly moves the bus marker to the new `(lat, lng)`.
   - Clicking the bus marker opens a popup with Driver Name, Photo, Phone, Bus Number, and Fixed Route, and highlights that bus's fixed route polyline + ordered stops on OpenStreetMap.
   - Client calculates **ETA** from current bus position to the student's boarding stop (`src/lib/geo.js`: Haversine distance + road-factor projection / live speed with a default urban bus speed fallback, e.g., 26 km/h). A frame older than 30 s is shown as **Signal lost**; `isLive: false` distinguishes **Trip ended** from **Not started**.

### 3. 10-Bus Live Map View
- `/fleet` (all roles) joins live telemetry with the 10 buses + driver metadata + boarding points from Supabase to display all 10 buses, fixed routes, and boarding point pins on one OpenStreetMap canvas, with a selected-bus detail panel and fleet KPIs (live / signal lost / not started).

## 5. Next.js App Structure (as built)
```text
src/
├── app/
│   ├── layout.js, page.js       # Root layout (fonts, AuthProvider), landing redirect
│   ├── login/page.js            # Login (role redirect + Remotion route preview + demo quick-fill)
│   ├── bus/page.js              # Bus Trip Console (Start Trip / Demo drive, map, students, call)
│   ├── drivers/page.js          # Driver Details CRUD (admin + bus roles)
│   ├── student/page.js          # Student Dashboard (ETA, My Bus / All Buses map, route stops)
│   ├── fleet/page.js            # All-buses Fleet Map
│   └── api/live-buses/route.js  # Server GPS writer (Supabase JWT check → Firebase Admin) + status
├── components/
│   ├── auth/RequireAuth.jsx     # Role guard (bus | student | admin)
│   ├── bus/BusConsole.jsx       # Trip controls, live status, student list, map
│   ├── drivers/DriverCrudPanel.jsx # Driver directory, bus roster, add/edit/assign/delete modals
│   ├── fleet/FleetMap.jsx       # Fleet KPIs, bus list, detail panel, map
│   ├── login/                   # LoginView + Remotion route preview player
│   ├── map/MapCanvas.jsx        # Leaflet + OpenStreetMap layers (markers, pins, routes, popups)
│   ├── providers/AuthProvider.jsx # Tab-scoped Supabase/preview session
│   ├── student/StudentDashboard.jsx # ETA hero, live map, My Bus / All Buses, route stops
│   └── ui/                      # AppShell, AppBar, Avatar, Logo, Modal, BootScreen
├── lib/
│   ├── supabaseClient.js        # Supabase browser client (sessionStorage-scoped sessions)
│   ├── firebaseClient.js        # Firebase RTDB client (auto-detects config)
│   ├── authService.js           # Sign in/out, profile, preview-mode accounts
│   ├── dataService.js           # Buses, stops, students, drivers CRUD, photo upload
│   ├── liveBusService.js        # RTDB subscribe/publish + local fallback channel
│   ├── geo.js                   # Haversine, projection, ETA, demo simulator telemetry
│   ├── mapUtils.js              # Bus position, live state, popup HTML
│   ├── constants.js             # Roles, intervals, stale threshold, route homes
│   └── demoSeed.js              # Generated demo seed (10 buses, 10 drivers, 81 stops, 120 students)
├── remotion/RouteLoop.jsx       # Remotion composition for login route animation
└── styles/globals.css           # Design tokens + shared utility classes
```
