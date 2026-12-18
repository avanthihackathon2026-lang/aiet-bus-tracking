# AIET Bus Tracking

> Step-by-step build plan from zero to live deployment.  
> See [PRD.md](./PRD.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [DESIGN.md](./DESIGN.md), [RULES.md](./RULES.md), and [TASKS.md](./TASKS.md) for full details.

---

## Step 1: Scaffold the Next.js App (Local Workspace)
1. Initialize a **Next.js (JavaScript)** project in `c:\AIET Bus Tracking` (keeping `docs/` intact).
2. Install the core dependencies:
   - `leaflet` — Free interactive maps via OpenStreetMap
   - `@supabase/supabase-js` — Authentication, PostgreSQL database, and driver photo storage
   - `firebase` — Firebase Realtime Database for 3-second live GPS updates
3. Create `.env.example` documenting all required `NEXT_PUBLIC_SUPABASE_*` and `NEXT_PUBLIC_FIREBASE_*` keys.
4. Set up the base folder structure under `src/`:
   - `src/app/` (`login`, `bus`, `drivers`, `student`, `fleet`)
   - `src/components/` (`map`, `bus`, `drivers`, `student`)
   - `src/lib/` (`supabaseClient.js`, `firebaseClient.js`, `geo.js`, `constants.js`)

---

## Step 2: Set Up Free Cloud Services (~10 Minutes)
1. **Supabase (Free Tier):**
   - Create a new Supabase project.
   - Copy Project URL and Anon Key into `.env.local`.
   - Create a public Storage bucket (`driver-photos`) for driver profile images.
2. **Firebase (Free Spark Plan):**
   - Create a Firebase project and enable **Realtime Database**.
   - Copy the web app configuration keys into `.env.local`.

---

## Step 3: Build Core Features in Order

### 1. Database Schema & Seed Data (Supabase)
- Create tables: `profiles`, `drivers` (standalone CRUD table), `buses` (with `auth_user_id`, fixed `route_name`, `route_polyline`, fixed `driver_id`), `stops`, and `students`.
- Enforce Row Level Security (RLS) policies for `bus` and `student` roles.
- Seed sample data for **10 AIET buses** (each with per-bus login credentials), fixed routes, boarding stops, fixed drivers, and sample students.

### 2. Authentication (`/login`)
- Build clean Email/Password login via Supabase Auth.
- Redirect **Bus Login** accounts -> `/bus` and **Student Login** accounts -> `/student`.

### 3. Shared Map & Geo Engine
- Build `LiveMap.jsx` with Leaflet.js + OpenStreetMap (client-only via `next/dynamic(..., { ssr: false })`).
- Build `BusMarker.jsx` showing live bus markers; clicking any bus opens **Driver Name, Photo, Phone Number, Bus Number, and Fixed Route** and draws its fixed route line on the map.
- Build `BoardingPointPin.jsx` showing only **Boarding Point Pins** along routes (no individual student pins), with a customizable popup listing students boarding at that point.
- Build `src/lib/geo.js` for coordinate validation, Haversine distance, ETA calculation, and stale-signal checks (`>30s`).

### 4. Bus Trip Console (`/bus`)
- Load the logged-in bus's fixed route, fixed assigned driver, boarding points, and assigned students.
- Implement **Start Trip** (from source) / **End Trip** using the Browser Geolocation API to push `{ lat, lng, speed, heading, isLive, updatedAt }` to Firebase `/live_buses/{busId}` every **3 seconds**.
- Build the core **Final Student List** (`StudentList.jsx`) on the website with search/filter, boarding stop, and one-tap `Call` (`tel:`).

### 5. Student Dashboard (`/student`) & Fleet Map (`/fleet`)
- `/student`: Highlight the student's assigned bus live via Firebase `onValue`, show `EtaBanner.jsx` (*"Bus will reach your stop in X minutes"*), clickable bus popup (Driver + Fixed Route), and a `My Bus` / `All Buses` toggle.
- `/fleet`: Display all **10+ AIET buses** moving live on one OpenStreetMap with fixed routes and boarding point pins.

### 6. Driver Details CRUD (`/drivers`)
- Build `DriverCrudPanel.jsx` to Create, View, Update, and Delete driver details (Name, Photo, Phone, License) and reassign a bus's fixed driver in rare cases (e.g., driver resignation) without changing bus login credentials.

---

## Step 4: Test & Deploy Free
1. Test 3-second GPS tracking, stale-signal handling, GPS permission-denied states, and mobile responsiveness.
2. Verify Supabase RLS and Firebase RTDB rules.
3. Push repository to **GitHub** and deploy to **Vercel** (configure environment variables in Vercel project settings).
