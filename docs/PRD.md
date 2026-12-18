# AIET Bus Tracking

> **Tagline:** *AIET Bus Tracking*  
> **Institution:** AIET (Multiple Buses — 10 College Buses at launch, scalable to any fleet size)  
> **Status:** Spec Finalized (v1.0 MVP)

---

## 1. Problem Statement
Every day, college students wait at bus stops without knowing where their bus is, whether it has already left, how many minutes it will take to arrive, or who the driver is. On the other side, drivers do not know which students are waiting at which stops and have no quick way to contact them. This causes missed buses, wasted time, and daily stress.

General map apps show roads and ride-hailing apps show cabs, but no dedicated tool shows live AIET college buses.

## 2. Solution Overview
**AIET Bus Tracking** is a live college bus tracking web application built for AIET that connects **Drivers** and **Students** on one live **OpenStreetMap** interface:
- Supports **10 college buses** live on OpenStreetMap with **3-second GPS updates**.
- Clicking a **bus marker** reveals **driver & route details** (driver name, photo, phone number, bus number, and fixed route) and highlights that bus's fixed route line and stops on the map.
- Only **bus markers** and **boarding point pins** are plotted on the map—clicking a **boarding point pin** opens the details of all students boarding at that stop (name, phone number, boarding status).
- Runs on a **100% free-tier stack** (Next.js, Supabase, Firebase Realtime Database, Leaflet.js + OpenStreetMap, Browser Geolocation API, Vercel).

## 3. User Roles & Logins

### A. Bus Login (Used by the Driver)
1. **Bus Credentials Authentication:** Each bus (`AIET-01` .. `AIET-10`, etc.) has its own login account via Supabase Auth—instead of tying login credentials to individual drivers.
2. **Trip Control (Start from Source):** Each bus has a fixed assigned driver by default. The driver simply logs in with that bus's credentials and clicks **Start Trip** from the source stop—no extra setup needed. Live GPS begins sharing every **3 seconds** via the Browser Geolocation API to Firebase Realtime Database, putting the bus live on the map (and stops on **End Trip**).
3. **Driver Details CRUD (For Rare Changes):** Driver profiles (**Name, Photo, Phone Number, License Number**) and bus-to-driver assignments support full **Create, Read, Update, and Delete (CRUD)** operations independently of bus logins—used only in rare cases such as a driver resigning, being replaced, or updating their phone/photo.
4. **Final Student List (Core Website View):** Displays the full list of all students assigned to that bus right on the website with:
   - **Name**
   - **Boarding Stop**
   - **Phone Number** (with direct one-tap **Call** action via `tel:`)
5. **Live Map with Boarding Point Pins (Customizable Stop Student Info):** Only **boarding point pins** are shown on the map (no individual student pins). As a customizable feature on pin click, clicking any **boarding point pin** opens the student details for that stop (**Name, Phone Number, and one-tap Call via `tel:`**).

### B. Student Login
1. **Authentication:** Student logs in via Supabase Auth.
2. **Live Bus Map (Assigned Bus + Multi-Bus Toggle):** Student sees their assigned bus highlighted with live ETA, and can view all live AIET buses moving on OpenStreetMap.
3. **Bus, Driver & Route Details Popup:** Clicking any bus icon displays:
   - **Driver Name**
   - **Driver Photo**
   - **Driver Phone Number** (callable)
   - **Bus Number**
   - **Fixed Route** (route name + ordered stops / fixed route line drawn on the map)
4. **Live ETA Display:** Student sees a clear live ETA banner (e.g., *"Bus will reach your stop in 8 minutes"*), eliminating long waits on the road.

> **Note on Multi-Bus View:** While the Student Dashboard focuses on the student's assigned bus, the platform supports all **10 AIET buses** live on a single OpenStreetMap view (for fleet/overview visibility and multi-bus tracking).

## 4. Key MVP Features
1. **Live GPS Tracking for 10 Buses on One Map** (3-second broadcast interval)
2. **Interactive Bus Marker Popup** -> Driver Name, Photo, Phone Number, Bus Number, and Fixed Route (plus route polyline/stops rendered on map)
3. **Boarding Point Pins on Map (Customizable Student Info Popup)** -> Only boarding points are pinned on the map; clicking a boarding point pin optionally/customizably opens the student details for that stop (Name, Phone Number, Call button)
4. **Bus Trip Console (Bus Login)** -> Login per bus, Start Trip from source / End Trip toggle, GPS status indicator, **Final Student List** of all members on the website, and one-tap Call button
5. **Driver Details CRUD** -> Create, Read, Update, and Delete driver profiles (Name, Photo, Phone, License) and assign drivers to buses
6. **Student Dashboard** -> Live assigned bus tracking + multi-bus view, Driver/Bus/Route details popup, and live ETA calculation to the student's boarding stop
7. **Live ETA Calculation** -> Real-time arrival estimate based on live bus coordinates, distance/route to stop, and speed/average speed fallback

## 5. Non-Functional Requirements
- **Update Cadence:** Driver location pushed every **3 seconds** while a trip is active.
- **Cost:** Zero paid API dependencies (uses OpenStreetMap + Leaflet.js instead of Google Maps API).
- **Usability:** Mobile-first responsive web UI; understandable in under 30 seconds.
- **Reliability & Privacy:**
  - GPS broadcasting is active **only** after the driver clicks **Start Trip** and stops on **End Trip**.
  - UI handles GPS permission denial, stale timestamps (offline/paused bus), and empty/unassigned states gracefully.

## 6. Future Scope (Post-MVP)
- **Proximity Push Notifications:** Alert the student when the bus is **5 minutes away** from their stop.
- **Auto-Attendance:** Automatically mark attendance when a student boards the bus.
- **Parent Login:** Dedicated parent access to track their child's bus live.
- **Multi-Institution Scaling:** Extendable to other schools, colleges, and corporate shuttles.
