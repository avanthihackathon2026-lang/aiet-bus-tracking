# AIET Bus Tracking

> **Tagline:** *AIET Bus Tracking*  
> **Goal:** Understandable in 30 seconds, zero clutter, mobile-first for students on the road and drivers on the college bus.

---

## 1. UX Principles
- **30-Second Clarity:** The moment a student or driver logs in, the primary action/answer is visible above the fold (Student sees bus + ETA; Driver sees Start Trip + student list).
- **Uber/Ola-Style Map Familiarity:** Full-height interactive OpenStreetMap canvas with floating status cards/bottom sheets.
- **High-Contrast Outdoor Readability:** Students and drivers use the app outdoors in sunlight—use crisp contrast, bold typography, and color + icon + label status badges.
- **One-Tap Actions:** Drivers should be able to start a trip or call a student with a single tap (`44x44px` minimum touch target).

## 2. Visual Identity & Tokens
- **Brand Name:** AIET Bus Tracking
- **Theme:** Clean light map canvas paired with high-contrast slate/navy surfaces and vibrant transit accents.
- **Color Palette (Starter Tokens):**
  - **Primary Transit Blue:** `#2563EB` (primary buttons, route accents)
  - **Bus Live Green:** `#16A34A` (active trip badge)
  - **Approaching Amber:** `#D97706` (boarding point pin, arriving soon)
  - **Offline / Signal Stale / End Trip Red:** `#DC2626` (end trip, stale GPS warning)
  - **Surface / Cards:** `#FFFFFF` with subtle border `#E2E8F0` and soft elevation shadow
  - **Text Primary / Muted:** `#0F172A` / `#475569`

## 3. Core Screens & Components

### 1. Login Screen (`/login`)
- **AIET Bus Tracking** logo + tagline (*"AIET Bus Tracking"*)
- Clean email/password login (with clear role routing for **Bus Login** -> `/bus` and **Student Login** -> `/student`).
- Quick visual cue showing **Bus Portal (for Drivers)** vs. **Student Portal** access.

### 2. Bus Trip Console (`/bus` — Used by Driver)
- **Top Control Bar:** Bus Number (`AIET-XX`), Fixed Route badge, fixed assigned Driver badge, Trip Status pill (`Not Started` / `Live • Sharing every 3s`), and primary **`Start Trip`** (green) / **`End Trip`** (red) button to go live directly from the source stop.
- **Split / Tabbed Mobile View:**
  - **Final Student List Panel (Core Website Feature):** Searchable/scrollable full list of all students assigned to that bus already available on the website:
    - Student Name + Boarding Stop
    - Direct **`Call`** button (`tel:<phone>`)
  - **Live Map Panel (Boarding Point Pins + Customizable Student Info):** OpenStreetMap showing the bus's live marker, fixed route line, and **Boarding Point Pins** only (no individual student pins). As a customizable map interaction, clicking a **Boarding Point Pin** opens a popup showing the students boarding at that point (**Name, Phone Number, and direct `Call` button**).

### 3. Driver Details Management (`/drivers` — CRUD for Rare Changes)
- Create, View, Edit, and Delete driver profiles (**Driver Name, Photo upload/URL, Phone Number, License Number**).
- Used only for rare changes (e.g., if a driver resigns or updates contact details) to reassign or update a bus's fixed driver without modifying bus login credentials.

### 4. Student Dashboard (`/student`)
- **Top Live ETA Banner:** Prominent card displaying:
  - *"Bus AIET-04 will reach [Stop Name] in **8 minutes**"* (or *"Trip not started yet"* / *"Bus has arrived"*).
- **Full-Bleed Live Map:** OpenStreetMap centered on the student's assigned bus + boarding stop pin, with an easy toggle (`My Bus` / `All Buses`) to see every live AIET bus on the map.
- **Clickable Bus Marker Popup / Bottom Card:**
  - **Driver Photo** (circular avatar)
  - **Driver Name**
  - **Bus Number**
  - **Driver Phone Number** (one-tap **`Call Driver`** button)
  - **Fixed Route** (route name + stops list, with fixed route polyline drawn on the map)
  - Live indicator (`Updated 2s ago`)

### 5. Fleet Map View (`/fleet` — All Buses Overview)
- Single OpenStreetMap showing all **10 AIET buses** live simultaneously, plus fixed routes and boarding point pins.
- Clicking any bus marker opens its driver & route details popup and highlights its fixed route line on the map; clicking any boarding point pin shows the boarding point details (and students at that stop for authorized bus views).

## 4. Empty, Error & Permission States
- **GPS Permission Denied (Driver):** Clear instruction banner explaining how to enable browser location permissions.
- **Trip Not Started (Student):** Friendly state showing scheduled route/driver card with `"Driver hasn't started the trip yet"`.
- **Stale Signal (>30s without update):** Badge turns amber/red (`"Last seen X mins ago"`) so commuters aren't misled by frozen markers.
