/**
 * Verifies Supabase auth logins + Row Level Security from the outside,
 * using only the public anon key (exactly like the browser app).
 * Run: node scripts/verify-rls.mjs
 */
import { loadEnv } from "./env.mjs";

loadEnv();

const URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const PASSWORD = "AietBus@2026";

function fail(msg) {
  console.error("✖", msg);
  process.exitCode = 1;
}
function ok(msg) {
  console.log("✔", msg);
}

async function signIn(email) {
  const res = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error(`Login failed for ${email}: ${data.error_description || data.msg || res.status}`);
  return { token: data.access_token, user: data.user };
}

async function rest(token, method, pathAndQuery, body) {
  const headers = { apikey: ANON, "Content-Type": "application/json", Prefer: "return=representation" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${URL}/rest/v1/${pathAndQuery}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

const bus01 = await signIn("bus01@aietbustracking.app");
const student01 = await signIn("student01@aietbustracking.app");
const admin = await signIn("admin@aietbustracking.app");
ok(`Logins work: bus01 (${bus01.user.id.slice(0, 8)}…), student01 (${student01.user.id.slice(0, 8)}…), admin (${admin.user.id.slice(0, 8)}…)`);

// Profiles
const busProfile = await rest(bus01.token, "GET", `profiles?select=role,full_name,phone&id=eq.${bus01.user.id}`);
if (busProfile.data?.[0]?.role === "bus") ok(`bus01 profile: ${busProfile.data[0].full_name} (${busProfile.data[0].role})`);
else fail(`bus01 profile wrong: ${JSON.stringify(busProfile.data)}`);

const adminProfiles = await rest(admin.token, "GET", "profiles?select=id");
if (adminProfiles.data?.length === 21) ok("admin reads all 21 profiles");
else fail(`admin profiles count = ${adminProfiles.data?.length}`);

// Buses + nested joins
const buses = await rest(bus01.token, "GET", "buses?select=id,bus_number,route_name,route_label,route_polyline,driver:drivers(id,full_name,phone,photo_url,license_number,is_active),stops(id,name,lat,lng,sequence_order)&order=bus_number.asc");
if (buses.status === 200 && buses.data?.length === 10) {
  const b1 = buses.data[0];
  ok(`bus01 reads 10 buses; first = ${b1.bus_number} (${b1.route_name}) · driver=${b1.driver?.full_name} · stops=${b1.stops?.length} · polyline=${b1.route_polyline?.length}`);
  if (b1.stops?.[0]?.sequence_order !== 1) {
    // Nested stops are not sorted by PostgREST unless specified — app sorts client-side.
    console.log("  note: nested stops arrive unsorted; dataService sorts by sequence_order");
  }
} else {
  fail(`buses read failed: status ${buses.status} count ${buses.data?.length}`);
}

// Student scoping
const busStudents = await rest(bus01.token, "GET", "students?select=id,full_name,phone,roll_number,bus_id,stop_id,stop:stops(id,name,sequence_order)&bus_id=eq.bus-01");
if (busStudents.data?.length === 12 && busStudents.data.every((s) => s.bus_id === "bus-01")) ok("bus01 reads exactly its 12 students");
else fail(`bus01 students: ${busStudents.data?.length}`);

const busAllStudents = await rest(bus01.token, "GET", "students?select=id,bus_id");
if (busAllStudents.data?.length === 12) ok("bus01 cannot see other buses' students (RLS scoped)");
else fail(`bus01 sees ${busAllStudents.data?.length} students — expected 12`);

const studentOwn = await rest(student01.token, "GET", "students?select=id,full_name,roll_number,bus_id,stop_id,stop:stops(id,name,lat,lng,sequence_order)");
if (studentOwn.data?.length === 1 && studentOwn.data[0].bus_id === "bus-01") {
  ok(`student01 reads only own record: ${studentOwn.data[0].full_name} · stop ${studentOwn.data[0].stop?.name} · bus ${studentOwn.data[0].bus_id}`);
} else {
  fail(`student01 students: ${JSON.stringify(studentOwn.data)}`);
}

const adminStudents = await rest(admin.token, "GET", "students?select=id");
if (adminStudents.data?.length === 120) ok("admin reads all 120 students");
else fail(`admin students: ${adminStudents.data?.length}`);

// Write scoping
const studentWrite = await rest(student01.token, "POST", "drivers", { full_name: "Hacker", phone: "+910000000000" });
if (studentWrite.status === 403 || studentWrite.status === 401) ok(`student driver write blocked (HTTP ${studentWrite.status})`);
else fail(`student driver write was NOT blocked: ${studentWrite.status} ${JSON.stringify(studentWrite.data)}`);

const busForeignUpdate = await rest(bus01.token, "PATCH", "buses?id=eq.bus-02", { driver_id: null });
const busForeignCheck = await rest(bus01.token, "GET", "buses?select=id,driver_id&id=eq.bus-02");
if (busForeignCheck.data?.[0]?.driver_id) ok("bus01 cannot modify bus-02 (RLS blocks cross-bus update)");
else fail("bus01 modified bus-02 — RLS gap");

const tempDriver = await rest(bus01.token, "POST", "drivers", { full_name: "RLS Test Driver", phone: "+919999999999", is_active: true });
if (tempDriver.status === 201 && tempDriver.data?.[0]?.id) {
  const id = tempDriver.data[0].id;
  const bus01OriginalDriver = buses.data.find((b) => b.id === "bus-01").driver.id;
  const assign = await rest(bus01.token, "PATCH", "buses?id=eq.bus-01", { driver_id: id });
  if (assign.status === 204 || assign.status === 200) ok("bus01 can reassign its own bus driver");
  else fail(`bus01 own-bus update failed: ${assign.status} ${JSON.stringify(assign.data)}`);
  // restore + cleanup
  await rest(bus01.token, "PATCH", "buses?id=eq.bus-01", { driver_id: bus01OriginalDriver });
  const del = await rest(bus01.token, "DELETE", `drivers?id=eq.${id}`);
  if (del.status === 204 || del.status === 200) ok("bus01 can delete a driver (CRUD cleanup)");
  else fail(`delete driver failed: ${del.status}`);
} else {
  fail(`bus01 driver insert failed: ${tempDriver.status} ${JSON.stringify(tempDriver.data)}`);
}

// Anon access
const anonBuses = await rest(null, "GET", "buses?select=id");
if (anonBuses.status === 401 || (anonBuses.status === 200 && (anonBuses.data?.length ?? 0) === 0)) {
  ok(`anonymous /buses blocked (HTTP ${anonBuses.status}, rows ${anonBuses.data?.length ?? 0})`);
} else {
  fail(`anonymous /buses leaked ${anonBuses.data?.length} rows`);
}

// Trigger check: create a throwaway user via Admin API and confirm profile row exists, then delete
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const testEmail = `rls-check-${Date.now()}@aietbustracking.app`;
const createRes = await fetch(`${URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" },
  body: JSON.stringify({ email: testEmail, password: "Temp#Pass12345", email_confirm: true, user_metadata: { role: "student", full_name: "Trigger Test" } }),
});
const created = await createRes.json();
if (createRes.ok && created.id) {
  const trigProfile = await rest(admin.token, "GET", `profiles?select=id,role,full_name&id=eq.${created.id}`);
  if (trigProfile.data?.[0]?.role === "student") ok("new auth user trigger creates a profile automatically");
  else fail(`trigger profile missing: ${JSON.stringify(trigProfile.data)}`);
  await fetch(`${URL}/auth/v1/admin/users/${created.id}`, { method: "DELETE", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
} else {
  fail(`could not create trigger-test user: ${JSON.stringify(created)}`);
}

console.log(process.exitCode ? "\nRLS verification finished with FAILURES." : "\nAll RLS + auth checks passed.");
