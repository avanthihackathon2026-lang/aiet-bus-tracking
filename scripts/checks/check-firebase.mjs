/**
 * Verifies the secure live-GPS path end to end against the real Firebase RTDB:
 *   Supabase bus session → POST /api/live-buses → Firebase Admin write → public RTDB read
 * Also checks access boundaries (no token, wrong bus, bad payload, direct client write denied)
 * and cleans up its test frame afterwards.
 *
 * Run: node --env-file=.env scripts/checks/check-firebase.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { loadEnv } from "../env.mjs";

loadEnv();

const BASE = process.env.BASE_URL || "http://localhost:3100";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const DB_URL = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
const DEMO_PASSWORD = "AietBus@2026"; // public demo seed password

let failures = 0;
function check(name, cond, detail) {
  if (cond) console.log(`  PASS  ${name}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${name}${detail !== undefined ? ` → ${JSON.stringify(detail)?.slice(0, 500)}` : ""}`);
  }
}

function adminDb() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY missing");
  const parsed = JSON.parse(raw.trim());
  if (typeof parsed.private_key === "string" && !parsed.private_key.includes("\n")) {
    parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
  }
  const app = getApps().length ? getApp() : initializeApp({ credential: cert(parsed), databaseURL: DB_URL });
  return getDatabase(app);
}

async function postFrame(token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api/live-buses`, { method: "POST", headers, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const sampleFrame = {
  busId: "bus-04",
  busNumber: "FAKE-99",
  lat: 17.781234,
  lng: 83.371234,
  speed: 24.5,
  heading: 91,
  isLive: true,
  source: "demo",
};

if (!SUPABASE_URL || !ANON_KEY) {
  console.error("Supabase env vars missing — run with --env-file=.env");
  process.exit(1);
}
if (!DB_URL || !process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
  console.error("Firebase env vars missing — run with --env-file=.env");
  process.exit(1);
}

const db = adminDb();
try {
  // Never leave stale data if a previous run died mid-test.
  await db.ref("live_buses/bus-04").remove();

  console.log("\n── API status ───────────────────────────────────────");
  const statusRes = await fetch(`${BASE}/api/live-buses`);
  const status = await statusRes.json();
  check("GET /api/live-buses 200 + serverWriterConfigured=true", statusRes.status === 200 && status.serverWriterConfigured === true, status);

  console.log("\n── Access boundaries ────────────────────────────────");
  const noToken = await postFrame(null, sampleFrame);
  check("POST without token → 401", noToken.status === 401, noToken);
  const badToken = await postFrame("not-a-real-jwt", sampleFrame);
  check("POST with invalid token → 401", badToken.status === 401, badToken);

  const supabase = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: "bus04@aietbustracking.app",
    password: DEMO_PASSWORD,
  });
  check("bus04 Supabase sign-in", Boolean(authData?.session?.access_token) && !authError, authError?.message);
  const token = authData?.session?.access_token;
  if (!token) throw new Error("Cannot continue without a bus session");

  const wrongBus = await postFrame(token, { ...sampleFrame, busId: "bus-05" });
  check("bus04 posting as bus-05 → 403", wrongBus.status === 403 && /own bus/i.test(wrongBus.json.error || ""), wrongBus);

  const badPayload = await postFrame(token, { ...sampleFrame, lat: 999 });
  check("out-of-range latitude → 400", badPayload.status === 400, badPayload);

  console.log("\n── Secure write → RTDB → public read ────────────────");
  const ok = await postFrame(token, sampleFrame);
  check("bus04 POST own frame → 200 ok", ok.status === 200 && ok.json.ok === true && ok.json.busId === "bus-04", ok);

  const publicRead = await fetch(`${DB_URL}/live_buses/bus-04.json`);
  const stored = await publicRead.json();
  check("RTDB public read 200", publicRead.status === 200, publicRead.status);
  check("stored frame has canonical busNumber (AIET-04)", stored?.busNumber === "AIET-04", stored?.busNumber);
  check("stored frame coordinates match", Math.abs(stored?.lat - sampleFrame.lat) < 1e-6 && Math.abs(stored?.lng - sampleFrame.lng) < 1e-6, stored);
  check("stored frame isLive + source demo", stored?.isLive === true && stored?.source === "demo", stored);
  check("stored frame updatedAt is server-generated & fresh", Number.isFinite(stored?.updatedAt) && Date.now() - stored.updatedAt < 15000, stored?.updatedAt);

  const directWrite = await fetch(`${DB_URL}/live_buses/bus-04.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spoof: true }),
  });
  check("anonymous direct RTDB write denied (401)", directWrite.status === 401, directWrite.status);

  console.log("\n── Cleanup ──────────────────────────────────────────");
  await db.ref("live_buses/bus-04").remove();
  const afterCleanup = await (await fetch(`${DB_URL}/live_buses/bus-04.json`)).json();
  check("test frame removed", afterCleanup === null, afterCleanup);

  console.log(`\n${failures === 0 ? "ALL FIREBASE LIVE-CHECK PASSED" : `${failures} CHECK(S) FAILED`}`);
} catch (err) {
  failures += 1;
  console.error("\nSCRIPT ERROR:", err?.message || err);
  await db.ref("live_buses/bus-04").remove().catch(() => {});
} finally {
  await getApp().delete().catch(() => {});
}
process.exit(failures === 0 ? 0 : 1);
