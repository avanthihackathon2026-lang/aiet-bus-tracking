# AIET Bus Tracking

> Guidelines for human contributors and AI agents building **AIET Bus Tracking**.

---

## 1. Tech Stack & Language Rules
- **Framework:** Next.js (App Router) using **JavaScript** (`.js` / `.jsx`), HTML, and CSS—do not introduce TypeScript unless explicitly requested.
- **Map Library:** Always use **Leaflet.js + OpenStreetMap** tiles. Never add paid Google Maps / Mapbox SDKs.
- **Data Split:**
  - Use **Supabase** for authentication (per-bus & student logins), roles (`bus`, `student`, `admin`), buses, CRUD-managed drivers, stops, and students.
  - Use **Firebase Realtime Database** strictly for high-frequency live GPS location (`lat`, `lng`, `speed`, `heading`, `isLive`, `updatedAt`).

## 2. Next.js & Leaflet Guardrails
- Leaflet relies on `window` and `document`. Always load map components with `next/dynamic(..., { ssr: false })` so Next.js SSR/build never crashes with `window is not defined`.
- Clean up Leaflet map instances, geolocation watchers (`clearWatch` / `clearInterval`), and Firebase `onValue` listeners on component unmount to prevent memory leaks and duplicate GPS writes.

## 3. GPS, ETA & Domain Guardrails
- **3-Second Broadcast Cadence:** Throttle/interval driver GPS updates to **3,000 ms** while a trip is active (`isLive: true`).
- **Privacy First:** Never capture or publish driver GPS before **Start Trip** is clicked, and always stop geolocation + set `isLive: false` when **End Trip** is clicked.
- **Coordinate Validation:** Validate `lat` in `[-90, 90]` and `lng` in `[-180, 180]` (and non-NaN) before writing to Firebase or rendering markers.
- **Stale Location Detection:** Compare `updatedAt` against `Date.now()`. If a bus has not updated in >30 seconds (configurable in `constants.js`), display a clear `"Signal Lost / Stale"` indicator instead of pretending the data is fresh.
- **Shared Geo Utilities:** Keep Haversine distance and ETA math in a single shared helper (`src/lib/geo.js`) rather than duplicating calculations across components.

## 4. Security & Environment Variables
- Never commit `.env.local` or secret keys; maintain a `.env.example` documenting required `NEXT_PUBLIC_SUPABASE_*` and `NEXT_PUBLIC_FIREBASE_*` keys.
- Enforce **Supabase Row Level Security (RLS)**:
  - Students can read all active buses, drivers, and stops (to support the multi-bus live map) and their own student record, without exposing other students' private details.
  - Bus accounts (`role: 'bus'`) can read students assigned to their bus, update their bus's active driver assignment, and manage Driver Details CRUD as permitted.
- Restrict Firebase RTDB rules so each bus account can write only to its own `/live_buses/{busId}` node during active sessions.

## 5. Code Quality & Documentation
- Keep components small and single-purpose (map rendering separated from data-fetching hooks/services).
- Handle loading, empty, GPS-permission-denied, and offline error states cleanly in every view.
- Update `docs/TASKS.md` and `docs/MEMORY.md` whenever features are completed or architectural decisions change.
