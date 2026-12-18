/**
 * Builds deterministic seed data for AIET Bus Tracking:
 *  - fetches road-following route polylines from OSRM (public demo server)
 *  - writes scripts/seed-data.json (used by scripts/seed-supabase.mjs)
 *  - writes src/lib/demoSeed.js (used by the app's built-in preview/demo mode)
 *
 * Run: node scripts/build-seed.mjs
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();

const CAMPUS = {
  name: "Avanthi Institute of Engineering & Technology",
  short: "AIET Campus",
  stopName: "AIET Campus (Tagarapuvalasa)",
  lat: 17.9422,
  lng: 83.42125,
  address: "Tagarapuvalasa, Bheemunipatnam, Visakhapatnam, Andhra Pradesh 531162",
};

// Geocoded boarding points (Visakhapatnam district, verified via Nominatim / OSRM)
const P = {
  "RK Beach": [17.71136, 83.31777],
  Siripuram: [17.72082, 83.31722],
  "RTC Complex": [17.72386, 83.30689],
  "Gurudwara Jn": [17.73652, 83.30771],
  "Hanumanthawaka Jn": [17.7539, 83.3323],
  Rushikonda: [17.79307, 83.38487],
  Madhurawada: [17.81025, 83.35402],
  Marikavalasa: [17.83928, 83.35386],
  Kommadi: [17.83065, 83.33577],
  Anandapuram: [17.90389, 83.3705],
  "Vizag Railway Station": [17.72225, 83.29089],
  "Daba Gardens": [17.71723, 83.29865],
  "Jagadamba Jn": [17.71238, 83.303],
  Akkayyapalem: [17.73819, 83.29916],
  Maddilapalem: [17.73556, 83.32081],
  Kurmannapalem: [17.68667, 83.16946],
  Gajuwaka: [17.6814, 83.21301],
  Malkapuram: [17.68683, 83.24264],
  Sriharipuram: [17.68987, 83.233],
  "NAD Jn": [17.74476, 83.2334],
  Gopalapatnam: [17.74837, 83.22001],
  "Simhachalam": [17.76632, 83.25052],
  Adavivaram: [17.78219, 83.26595],
  "Pothinamallayya Palem": [17.80418, 83.34589],
  Seethammadhara: [17.74502, 83.30616],
  "MVP Colony": [17.74226, 83.33569],
  Pendurthi: [17.82136, 83.20658],
  "Sujatha Nagar": [17.79792, 83.21543],
  Vepagunta: [17.77443, 83.21537],
  "Bheemili Bus Stand": [17.8979, 83.44593],
  Kapuluppada: [17.85362, 83.38556],
  "Tagarapuvalasa": [17.93013, 83.42566],
  Nerellavalasa: [18.04718, 83.36619],
  Dakamarri: [17.98899, 83.40097],
  Kothavalasa: [17.89907, 83.25027],
  Chinnamushidiwada: [17.81101, 83.20502],
  "Anakapalle Bus Station": [17.68587, 83.00239],
  Kasimkota: [17.66645, 82.96535],
  Parawada: [17.62973, 83.08979],
  "AIET Campus": [CAMPUS.lat, CAMPUS.lng],
};

const ROUTES = [
  {
    id: "bus-01",
    bus_number: "AIET-01",
    route_label: "City Center",
    route_name: "City Center via Beach Road",
    stops: [
      "RK Beach", "Siripuram", "RTC Complex", "Gurudwara Jn", "Hanumanthawaka Jn",
      "Rushikonda", "Madhurawada", "Marikavalasa", "Kommadi", "Anandapuram", "AIET Campus",
    ],
    driver: { full_name: "Ravi Kumar Naidu", phone: "+919848020001", license_number: "AP39 20190012345", photo_url: "https://randomuser.me/api/portraits/men/32.jpg" },
  },
  {
    id: "bus-02",
    bus_number: "AIET-02",
    route_label: "Old City",
    route_name: "Old City & Railway Station",
    stops: [
      "Vizag Railway Station", "Daba Gardens", "Jagadamba Jn", "Akkayyapalem", "Gurudwara Jn",
      "Maddilapalem", "Hanumanthawaka Jn", "Rushikonda", "Madhurawada", "Anandapuram", "AIET Campus",
    ],
    driver: { full_name: "Srinivasa Rao Pydi", phone: "+919848020002", license_number: "AP39 20180023456", photo_url: "https://randomuser.me/api/portraits/men/45.jpg" },
  },
  {
    id: "bus-03",
    bus_number: "AIET-03",
    route_label: "Gajuwaka",
    route_name: "Gajuwaka & Steel Plant",
    stops: [
      "Kurmannapalem", "Gajuwaka", "Malkapuram", "Sriharipuram", "NAD Jn",
      "Gopalapatnam", "Simhachalam", "Adavivaram", "Anandapuram", "AIET Campus",
    ],
    driver: { full_name: "Venkata Ramana Murthy", phone: "+919848020003", license_number: "AP39 20170034567", photo_url: "https://randomuser.me/api/portraits/men/52.jpg" },
  },
  {
    id: "bus-04",
    bus_number: "AIET-04",
    route_label: "Madhurawada",
    route_name: "Madhurawada Express",
    stops: [
      "Rushikonda", "Pothinamallayya Palem", "Madhurawada", "Marikavalasa", "Kommadi",
      "Anandapuram", "AIET Campus",
    ],
    driver: { full_name: "Surya Prakash Reddy", phone: "+919848020004", license_number: "AP39 20200045678", photo_url: "https://randomuser.me/api/portraits/men/64.jpg" },
  },
  {
    id: "bus-05",
    bus_number: "AIET-05",
    route_label: "MVP Colony",
    route_name: "MVP Colony & Seethammadhara",
    stops: [
      "Seethammadhara", "MVP Colony", "Hanumanthawaka Jn", "Rushikonda", "Madhurawada",
      "Marikavalasa", "Kommadi", "Anandapuram", "AIET Campus",
    ],
    driver: { full_name: "Appala Raju", phone: "+919848020005", license_number: "AP39 20160056789", photo_url: "https://randomuser.me/api/portraits/men/71.jpg" },
  },
  {
    id: "bus-06",
    bus_number: "AIET-06",
    route_label: "Pendurthi",
    route_name: "Pendurthi & Sujatha Nagar",
    stops: [
      "Pendurthi", "Sujatha Nagar", "Vepagunta", "Gopalapatnam", "Simhachalam",
      "Adavivaram", "Anandapuram", "AIET Campus",
    ],
    driver: { full_name: "Nageswara Rao", phone: "+919848020006", license_number: "AP39 20150067890", photo_url: "https://randomuser.me/api/portraits/men/78.jpg" },
  },
  {
    id: "bus-07",
    bus_number: "AIET-07",
    route_label: "Bheemili",
    route_name: "Bheemili Local",
    stops: ["Bheemili Bus Stand", "Kapuluppada", "Tagarapuvalasa", "AIET Campus"],
    driver: { full_name: "Simhachalam Babji", phone: "+919848020007", license_number: "AP39 20190078901", photo_url: "https://randomuser.me/api/portraits/men/22.jpg" },
  },
  {
    id: "bus-08",
    bus_number: "AIET-08",
    route_label: "Srikakulam Road",
    route_name: "Srikakulam Road",
    stops: ["Nerellavalasa", "Dakamarri", "Tagarapuvalasa", "AIET Campus"],
    driver: { full_name: "Tirupathi Rao", phone: "+919848020008", license_number: "AP39 20180089012", photo_url: "https://randomuser.me/api/portraits/men/36.jpg" },
  },
  {
    id: "bus-09",
    bus_number: "AIET-09",
    route_label: "Kothavalasa",
    route_name: "Kothavalasa & Simhachalam",
    stops: [
      "Kothavalasa", "Chinnamushidiwada", "Gopalapatnam", "Simhachalam", "Adavivaram",
      "Anandapuram", "AIET Campus",
    ],
    driver: { full_name: "Ganesh Varma", phone: "+919848020009", license_number: "AP39 20210090123", photo_url: "https://randomuser.me/api/portraits/men/85.jpg" },
  },
  {
    id: "bus-10",
    bus_number: "AIET-10",
    route_label: "Anakapalle",
    route_name: "Anakapalle & Parawada",
    stops: [
      "Anakapalle Bus Station", "Kasimkota", "Parawada", "Kurmannapalem", "Gajuwaka",
      "NAD Jn", "Gopalapatnam", "Adavivaram", "Anandapuram", "AIET Campus",
    ],
    driver: { full_name: "Mohan Rao", phone: "+919848020010", license_number: "AP39 20140001234", photo_url: "https://randomuser.me/api/portraits/men/41.jpg" },
  },
];

// Demo login student per bus (real Supabase auth accounts)
const DEMO_STUDENTS = [
  { name: "Ananya Rao", stop: "Hanumanthawaka Jn" },
  { name: "Karthik Varma", stop: "Jagadamba Jn" },
  { name: "Divya Sri", stop: "NAD Jn" },
  { name: "Harsha Vardhan", stop: "Madhurawada" },
  { name: "Meghana Reddy", stop: "MVP Colony" },
  { name: "Sai Teja", stop: "Pendurthi" },
  { name: "Lakshmi Prasanna", stop: "Bheemili Bus Stand" },
  { name: "Rohit Chowdary", stop: "Dakamarri" },
  { name: "Nandini Devi", stop: "Kothavalasa" },
  { name: "Praveen Kumar", stop: "Gajuwaka" },
];

const MALE_FIRST = ["Aditya", "Arjun", "Charan", "Deepak", "Ganesh", "Harish", "Kiran", "Manoj", "Naveen", "Pavan", "Rahul", "Sandeep", "Sathwik", "Tarun", "Vamsi", "Varun", "Vijay", "Yashwanth", "Akash", "Lokesh", "Rohit", "Surya"];
const FEMALE_FIRST = ["Aishwarya", "Bhavana", "Chandana", "Deepika", "Gayatri", "Harika", "Indira", "Janaki", "Kavya", "Lahari", "Manasa", "Nithya", "Pooja", "Ramya", "Sahithi", "Sravani", "Swathi", "Tejaswi", "Vandana", "Yamini", "Sneha", "Sirisha"];
const SURNAMES = ["Reddy", "Naidu", "Rao", "Varma", "Chowdary", "Patnaik", "Sarma", "Kumar", "Prasad", "Devi", "Sri", "Lakshmi", "Raj", "Babu", "Ganesh", "Satya"];

function detIndex(seed, mod) {
  const h = crypto.createHash("sha1").update(String(seed)).digest();
  return h.readUInt32BE(0) % mod;
}
function detPhone(seed, base) {
  const h = crypto.createHash("sha1").update(String(seed)).digest();
  const n = 10000 + (h.readUInt32BE(0) % 89999);
  return `+91${base}${n}`;
}
function uuid() {
  return crypto.randomUUID();
}

function haversineKm([lat1, lng1], [lat2, lng2]) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function polylineKm(poly) {
  let d = 0;
  for (let i = 1; i < poly.length; i++) d += haversineKm(poly[i - 1], poly[i]);
  return d;
}

function downsample(poly, maxPoints = 500) {
  if (poly.length <= maxPoints) return poly;
  const step = poly.length / maxPoints;
  const out = [];
  for (let i = 0; i < maxPoints; i++) out.push(poly[Math.floor(i * step)]);
  out[out.length - 1] = poly[poly.length - 1];
  return out;
}

async function fetchOsrmRoute(coords) {
  // coords: [[lat,lng],...] -> OSRM wants lng,lat;lng,lat
  const pathStr = coords.map(([lat, lng]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/driving/${pathStr}?overview=full&geometries=geojson&steps=false`;
  const res = await fetch(url, { headers: { "User-Agent": "AIET-Bus-Tracking-Seed/1.0" } });
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const data = await res.json();
  if (data.code !== "Ok" || !data.routes?.[0]?.geometry?.coordinates) throw new Error(`OSRM code ${data.code}`);
  const latlngs = data.routes[0].geometry.coordinates.map(([lng, lat]) => [Number(lat.toFixed(5)), Number(lng.toFixed(5))]);
  return { polyline: downsample(latlngs, 500), distanceM: data.routes[0].distance, durationS: data.routes[0].duration };
}

function fallbackPolyline(stopCoords) {
  const out = [];
  for (let i = 0; i < stopCoords.length - 1; i++) {
    const [aLat, aLng] = stopCoords[i];
    const [bLat, bLng] = stopCoords[i + 1];
    const segs = 24;
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      out.push([Number((aLat + (bLat - aLat) * t).toFixed(5)), Number((aLng + (bLng - aLng) * t).toFixed(5))]);
    }
  }
  out.push(stopCoords[stopCoords.length - 1]);
  return out;
}

async function main() {
  const buses = [];
  const drivers = [];
  const stops = [];
  const students = [];
  const accounts = [];

  for (let i = 0; i < ROUTES.length; i++) {
    const r = ROUTES[i];
    const busIndex = i + 1;
    const busN = String(busIndex).padStart(2, "0");
    const driverId = uuid();
    const stopRows = r.stops.map((name, idx) => {
      const [lat, lng] = P[name];
      return {
        id: uuid(),
        bus_id: r.id,
        name: name === "AIET Campus" ? CAMPUS.stopName : name,
        short_name: name,
        lat,
        lng,
        sequence_order: idx + 1,
      };
    });

    // Route polyline through every stop, following roads (OSRM), fallback = straight segments
    let routeResult = null;
    try {
      routeResult = await fetchOsrmRoute(stopRows.map((s) => [s.lat, s.lng]));
      console.log(`OSRM ok  ${r.bus_number} (${stopRows.length} stops): ${(routeResult.distanceM / 1000).toFixed(1)} km`);
    } catch (err) {
      console.warn(`OSRM fail ${r.bus_number}: ${err.message} — using fallback polyline`);
    }
    await new Promise((res) => setTimeout(res, 1100));
    const polyline = routeResult?.polyline ?? fallbackPolyline(stopRows.map((s) => [s.lat, s.lng]));

    drivers.push({
      id: driverId,
      ...r.driver,
      is_active: true,
    });

    const bus = {
      id: r.id,
      auth_user_id: null, // filled while seeding auth
      bus_number: r.bus_number,
      route_name: r.route_name,
      route_label: r.route_label,
      route_polyline: polyline,
      driver_id: driverId,
      distance_km: Number(polylineKm(polyline).toFixed(1)),
      stops: stopRows,
    };
    buses.push(bus);
    stops.push(...stopRows);

    // Demo student account for this bus (login: studentNN@aietbustracking.app)
    const demo = DEMO_STUDENTS[i];
    const demoStop = stopRows.find((s) => s.short_name === demo.stop) || stopRows[0];
    const demoStudentId = uuid();
    students.push({
      id: demoStudentId,
      auth_user_id: null,
      email: `student${busN}@aietbustracking.app`,
      full_name: demo.name,
      phone: `+9198480${String(30000 + busIndex).padStart(5, "0")}`,
      roll_number: `23A91A05${busN}01`,
      bus_id: r.id,
      stop_id: demoStop.id,
      is_demo_account: true,
    });

    // 11 more classmates per bus (not login accounts, visible in the driver's Final Student List)
    for (let k = 2; k <= 12; k++) {
      const isMale = detIndex(`${r.id}-${k}-g`, 2) === 0;
      const firstPool = isMale ? MALE_FIRST : FEMALE_FIRST;
      const first = firstPool[detIndex(`${r.id}-${k}-f`, firstPool.length)];
      const surname = SURNAMES[detIndex(`${r.id}-${k}-s`, SURNAMES.length)];
      const stopRow = stopRows[detIndex(`${r.id}-${k}-stop`, stopRows.length - 1)]; // never campus
      students.push({
        id: uuid(),
        auth_user_id: null,
        email: null,
        full_name: `${first} ${surname}`,
        phone: detPhone(`${r.id}-${k}-p`, "98481"),
        roll_number: `23A91A05${busN}${String(k).padStart(2, "0")}`,
        bus_id: r.id,
        stop_id: stopRow.id,
        is_demo_account: false,
      });
    }

    accounts.push({ role: "bus", email: `bus${busN}@aietbustracking.app`, bus_id: r.id, label: `${r.bus_number} • ${r.driver.full_name}` });
    accounts.push({ role: "student", email: `student${busN}@aietbustracking.app`, bus_id: r.id, label: `${demo.name} • ${r.bus_number} (${demo.stop})` });
  }

  const adminDriverId = drivers[0].id;
  // Make sure the drivers array uses the first driver id consistently
  drivers[0].id = adminDriverId;

  const seed = {
    generatedAt: new Date().toISOString(),
    campus: CAMPUS,
    demoPassword: "AietBus@2026",
    adminAccount: { email: "admin@aietbustracking.app", full_name: "AIET Transport Office" },
    accounts,
    drivers,
    buses: buses.map(({ stops: _s, ...b }) => b),
    stops,
    students: students.map((s) => ({ ...s, is_demo_account: undefined })),
    studentsRaw: students,
  };

  // Re-attach stops to buses for the app bundle
  const appBuses = buses.map((b) => ({
    id: b.id,
    bus_number: b.bus_number,
    route_name: b.route_name,
    route_label: b.route_label,
    route_polyline: b.route_polyline,
    driver_id: b.driver_id,
    stops: b.stops.map((s) => ({ id: s.id, bus_id: s.bus_id, name: s.name, short_name: s.short_name, lat: s.lat, lng: s.lng, sequence_order: s.sequence_order })),
  }));

  // ── Write seed JSON for the Supabase seeder ──────────────────
  fs.mkdirSync(path.join(ROOT, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "scripts", "seed-data.json"), JSON.stringify(seed, null, 2));

  // ── Write app seed module for built-in preview/demo mode ─────
  const demoModule = `// AUTO-GENERATED by scripts/build-seed.mjs — do not edit by hand.
// Used by the app's built-in preview mode (when Supabase keys are absent)
// and by the login page's demo account quick-fill.

export const DEMO_PASSWORD = ${JSON.stringify(seed.demoPassword)};

export const CAMPUS = ${JSON.stringify(CAMPUS, null, 2)};

export const DEMO_ACCOUNTS = ${JSON.stringify(accounts, null, 2)};

export const DEMO_ADMIN_ACCOUNT = ${JSON.stringify({ role: "admin", email: seed.adminAccount.email, full_name: seed.adminAccount.full_name })};

export const DEMO_DRIVERS = ${JSON.stringify(drivers, null, 2)};

export const DEMO_BUSES = ${JSON.stringify(appBuses)};

export const DEMO_STUDENTS = ${JSON.stringify(students.map((s) => ({ id: s.id, email: s.email, full_name: s.full_name, phone: s.phone, roll_number: s.roll_number, bus_id: s.bus_id, stop_id: s.stop_id, is_demo_account: s.is_demo_account })), null, 2)};
`;
  fs.writeFileSync(path.join(ROOT, "src", "lib", "demoSeed.js"), demoModule);

  console.log(`\nWrote seed: ${buses.length} buses, ${drivers.length} drivers, ${stops.length} stops, ${students.length} students.`);
  console.log("Total polyline points:", buses.reduce((a, b) => a + b.route_polyline.length, 0));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
