/**
 * Applies supabase/schema.sql and seeds the AIET Bus Tracking Supabase project:
 *  - auth users: 10 bus accounts, 10 student accounts, 1 admin (via Admin API)
 *  - profiles, drivers, buses (with real OSRM route polylines), stops, students
 *
 * Idempotent — safe to run again (existing auth users get their password/metadata refreshed).
 * Run: node scripts/seed-supabase.mjs
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { loadEnv } from "./env.mjs";

loadEnv();

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const DB_PASSWORD = process.env.SUPABASE_DB_PASSWORD || "";
const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || "";

if (!SUPABASE_URL || !SERVICE_KEY || !DB_PASSWORD || !PROJECT_REF) {
  console.error("Missing Supabase env values (URL / SERVICE_ROLE_KEY / DB_PASSWORD / PROJECT_REF).");
  process.exit(1);
}

const ROOT = process.cwd();
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "seed-data.json"), "utf8"));
const schemaSql = fs.readFileSync(path.join(ROOT, "supabase", "schema.sql"), "utf8");

// ── 1. Postgres schema ────────────────────────────────────────
const poolConfigs = [
  { host: "aws-1-ap-south-1.pooler.supabase.com", port: 5432 },
  { host: `db.${PROJECT_REF}.supabase.co`, port: 5432 },
];

let client = null;
for (const cfg of poolConfigs) {
  const c = new pg.Client({
    host: cfg.host,
    port: cfg.port,
    user: `postgres.${PROJECT_REF}`,
    password: DB_PASSWORD,
    database: "postgres",
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  });
  try {
    await c.connect();
    client = c;
    console.log(`Connected to Postgres via ${cfg.host}:${cfg.port}`);
    break;
  } catch (err) {
    console.warn(`Connect failed via ${cfg.host}: ${err.message}`);
    try {
      await c.end();
    } catch {
      /* ignore */
    }
  }
}
if (!client) {
  console.error("Could not connect to the Supabase Postgres database.");
  process.exit(1);
}

try {
  await client.query(schemaSql);
  console.log("✔ Schema applied (tables, RLS policies, triggers, storage bucket).");
} catch (err) {
  console.error("Schema apply failed:", err.message);
  await client.end();
  process.exit(1);
}

// ── 2. Auth users via Admin API ───────────────────────────────
const adminHeaders = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json",
};

async function adminFetch(method, urlPath, body) {
  const res = await fetch(`${SUPABASE_URL}${urlPath}`, {
    method,
    headers: adminHeaders,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg = data?.msg || data?.message || data?.error_description || data?.error || text || `HTTP ${res.status}`;
    const err = new Error(`${method} ${urlPath} → ${res.status}: ${msg}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function listAllUsers() {
  const all = [];
  let page = 1;
  for (;;) {
    const data = await adminFetch("GET", `/auth/v1/admin/users?page=${page}&per_page=1000`);
    const users = data?.users || [];
    all.push(...users);
    if (users.length < 1000) break;
    page += 1;
  }
  return all;
}

const password = seed.demoPassword; // AietBus@2026

const driverByBus = new Map(seed.drivers.map((d) => [d.id, d]));
const busAccounts = seed.buses.map((bus) => {
  const nn = bus.id.split("-")[1];
  const driver = driverByBus.get(bus.driver_id);
  return {
    email: `bus${nn}@aietbustracking.app`,
    role: "bus",
    full_name: `${bus.bus_number} Console`,
    phone: driver?.phone || null,
    bus_id: bus.id,
  };
});
const studentAccounts = seed.studentsRaw
  .filter((s) => s.is_demo_account && s.email)
  .map((s) => ({
    email: s.email,
    role: "student",
    full_name: s.full_name,
    phone: s.phone,
    student_id: s.id,
    bus_id: s.bus_id,
  }));
const adminAccount = {
  email: seed.adminAccount.email,
  role: "admin",
  full_name: seed.adminAccount.full_name,
  phone: null,
};

const accounts = [adminAccount, ...busAccounts, ...studentAccounts];
console.log(`Preparing ${accounts.length} auth users (1 admin, ${busAccounts.length} bus, ${studentAccounts.length} student)…`);

const existing = await listAllUsers();
const byEmail = new Map(existing.map((u) => [String(u.email || "").toLowerCase(), u]));
const emailToId = new Map();

for (const acc of accounts) {
  const metadata = { role: acc.role, full_name: acc.full_name, phone: acc.phone || null };
  const found = byEmail.get(acc.email.toLowerCase());
  try {
    if (found) {
      const updated = await adminFetch("PUT", `/auth/v1/admin/users/${found.id}`, {
        password,
        email_confirm: true,
        user_metadata: metadata,
      });
      emailToId.set(acc.email, updated.id || found.id);
      console.log(`  ↻ refreshed ${acc.email}`);
    } else {
      const created = await adminFetch("POST", "/auth/v1/admin/users", {
        email: acc.email,
        password,
        email_confirm: true,
        user_metadata: metadata,
      });
      emailToId.set(acc.email, created.id);
      console.log(`  + created   ${acc.email}`);
    }
  } catch (err) {
    console.error(`  ✖ ${acc.email}: ${err.message}`);
    throw err;
  }
}

// ── 3. Seed tables (transactional) ────────────────────────────
try {
  await client.query("begin");

  // Upsert profiles for every auth user we manage (trigger normally does this)
  for (const acc of accounts) {
    const id = emailToId.get(acc.email);
    await client.query(
      `insert into public.profiles (id, role, full_name, phone)
       values ($1, $2, $3, $4)
       on conflict (id) do update
         set role = excluded.role, full_name = excluded.full_name, phone = excluded.phone`,
      [id, acc.role, acc.full_name, acc.phone]
    );
  }

  // Clean previous seed rows (deterministic re-seed)
  await client.query("delete from public.students");
  await client.query("delete from public.stops");
  await client.query("delete from public.buses");
  await client.query("delete from public.drivers");

  // Drivers
  for (const d of seed.drivers) {
    await client.query(
      `insert into public.drivers (id, full_name, phone, photo_url, license_number, is_active)
       values ($1, $2, $3, $4, $5, $6)`,
      [d.id, d.full_name, d.phone, d.photo_url, d.license_number, d.is_active !== false]
    );
  }

  // Buses
  for (const b of seed.buses) {
    const nn = b.id.split("-")[1];
    const authId = emailToId.get(`bus${nn}@aietbustracking.app`) || null;
    await client.query(
      `insert into public.buses (id, auth_user_id, bus_number, route_name, route_label, route_polyline, driver_id)
       values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [b.id, authId, b.bus_number, b.route_name, b.route_label, JSON.stringify(b.route_polyline), b.driver_id]
    );
  }

  // Stops
  for (const s of seed.stops) {
    await client.query(
      `insert into public.stops (id, bus_id, name, short_name, lat, lng, sequence_order)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [s.id, s.bus_id, s.name, s.short_name, s.lat, s.lng, s.sequence_order]
    );
  }

  // Students (demo accounts linked to their auth user)
  let linked = 0;
  for (const st of seed.studentsRaw) {
    const authId = st.email ? emailToId.get(st.email) || null : null;
    if (authId) linked += 1;
    await client.query(
      `insert into public.students (id, auth_user_id, full_name, phone, roll_number, bus_id, stop_id)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [st.id, authId, st.full_name, st.phone, st.roll_number, st.bus_id, st.stop_id]
    );
  }

  await client.query("commit");
  console.log(`✔ Seeded: ${seed.drivers.length} drivers, ${seed.buses.length} buses, ${seed.stops.length} stops, ${seed.studentsRaw.length} students (${linked} linked to student logins).`);
} catch (err) {
  await client.query("rollback").catch(() => {});
  console.error("Seeding failed:", err.message);
  await client.end();
  process.exit(1);
}

// ── 4. Quick summary ──────────────────────────────────────────
const summary = await client.query(`
  select
    (select count(*) from public.profiles)::int as profiles,
    (select count(*) from public.profiles where role = 'bus')::int as bus_profiles,
    (select count(*) from public.profiles where role = 'student')::int as student_profiles,
    (select count(*) from public.profiles where role = 'admin')::int as admin_profiles,
    (select count(*) from public.drivers)::int as drivers,
    (select count(*) from public.buses where auth_user_id is not null)::int as buses_with_login,
    (select count(*) from public.stops)::int as stops,
    (select count(*) from public.students)::int as students,
    (select count(*) from public.students where auth_user_id is not null)::int as students_with_login
`);
console.log("Summary:", JSON.stringify(summary.rows[0]));

const buses = await client.query("select bus_number, auth_user_id is not null as login, jsonb_array_length(route_polyline) as pts, driver_id is not null as driver from public.buses order by bus_number");
for (const row of buses.rows) {
  console.log(`  ${row.bus_number}: login=${row.login} polyline_pts=${row.pts} driver=${row.driver}`);
}

await client.end();
console.log("\nDone. Demo login password:", password);
