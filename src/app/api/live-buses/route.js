// Secure live-GPS writer.
// Flow: Browser (logged-in bus account) → POST /api/live-buses with Supabase access token
//       → verify token + confirm the bus belongs to that account → write /live_buses/{busId}
//       to Firebase Realtime Database with the Admin SDK.
// Requires FIREBASE_SERVICE_ACCOUNT_KEY (and NEXT_PUBLIC_FIREBASE_DATABASE_URL) on the server.
// Without those, responds 503 so the client falls back to an alternative transport.
import { createClient } from "@supabase/supabase-js";
import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SPEED_KMH = 140;

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function parseServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) return null;
  try {
    let text = raw.trim();
    if (!text.startsWith("{")) {
      // Allow base64-encoded JSON too (handy for hosting dashboards)
      const decoded = Buffer.from(text, "base64").toString("utf8").trim();
      if (decoded.startsWith("{")) text = decoded;
    }
    const parsed = JSON.parse(text);
    if (!parsed || !parsed.project_id || !parsed.client_email || !parsed.private_key) return null;
    // Some dashboards store the key with literal "\n" sequences — normalise them.
    if (typeof parsed.private_key === "string" && !parsed.private_key.includes("\n")) {
      parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
    }
    return parsed;
  } catch {
    return null;
  }
}

function getServerDatabase() {
  const serviceAccount = parseServiceAccount();
  const databaseURL =
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
    process.env.FIREBASE_DATABASE_URL ||
    (serviceAccount ? `https://${serviceAccount.project_id}-default-rtdb.firebaseio.com` : "");
  if (!serviceAccount || !databaseURL) return null;
  const app = getApps().length
    ? getApp()
    : initializeApp({
        credential: cert(serviceAccount),
        databaseURL,
      });
  return getDatabase(app);
}

function getAuthClient(token) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  // Send the caller's Supabase access token on every PostgREST request so RLS
  // evaluates the query as that signed-in user (role `authenticated`), not `anon`.
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === "") return NaN;
  return Number(value);
}

function validateFrame(body) {
  if (!body || typeof body !== "object") return { error: "Request body must be a JSON object." };
  const busId = typeof body.busId === "string" ? body.busId.trim() : "";
  if (!/^bus-(0[1-9]|10)$/.test(busId)) return { error: "Unknown busId." };

  const lat = finiteNumber(body.lat);
  const lng = finiteNumber(body.lng);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  const isLive = Boolean(body.isLive);
  if (!hasCoords) return { error: "Latitude/longitude are missing or out of range." };

  const source = body.source === "demo" ? "demo" : "gps";
  const rawSpeed = finiteNumber(body.speed);
  // Speed arrives in m/s. Demo drive runs on a compressed clock (the whole route in
  // four minutes), so its simulated speed can exceed any real road speed — keep it
  // intact or student ETAs drift; clamp real GPS to a sane ceiling.
  const speedCap = source === "demo" ? 1200 : MAX_SPEED_KMH;
  const speed = Number.isFinite(rawSpeed) && rawSpeed >= 0 ? Math.min(rawSpeed, speedCap) : 0;
  const rawHeading = finiteNumber(body.heading);
  const heading = Number.isFinite(rawHeading) ? ((rawHeading % 360) + 360) % 360 : 0;

  return {
    frame: {
      busId,
      busNumber: typeof body.busNumber === "string" ? body.busNumber.slice(0, 24) : "",
      isLive,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      speed: Number(speed.toFixed(2)),
      heading: Number(heading.toFixed(1)),
      updatedAt: Date.now(),
      source,
    },
  };
}

export async function GET() {
  return json({
    service: "live-buses",
    serverWriterConfigured: Boolean(parseServiceAccount() && (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || process.env.FIREBASE_DATABASE_URL)),
  });
}

export async function POST(request) {
  const db = getServerDatabase();
  if (!db) {
    return json(
      {
        error:
          "Live GPS server writer is not configured yet. Add FIREBASE_SERVICE_ACCOUNT_KEY and NEXT_PUBLIC_FIREBASE_DATABASE_URL to enable it.",
      },
      503
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return json({ error: "Sign in as the bus account to share live location." }, 401);

  const authClient = getAuthClient(token);
  if (!authClient) return json({ error: "Supabase environment variables are missing on the server." }, 500);

  const { data: userData, error: userError } = await authClient.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) return json({ error: "Your session has expired. Sign in again." }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const { frame, error: validationError } = validateFrame(body);
  if (validationError) return json({ error: validationError }, 400);

  // Authorisation: the bus must be linked to this Supabase auth user.
  const { data: bus, error: busError } = await authClient
    .from("buses")
    .select("id, bus_number, auth_user_id")
    .eq("id", frame.busId)
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (busError) {
    console.error("[api/live-buses] bus lookup failed:", busError);
    return json({ error: "Could not verify which bus belongs to your account." }, 500);
  }
  if (!bus) return json({ error: "This account can only share location for its own bus." }, 403);

  // Keep the admin-written bus number canonical regardless of what the client sent.
  frame.busNumber = bus.bus_number || frame.busNumber;

  try {
    await db.ref(`live_buses/${frame.busId}`).set(frame);
  } catch (err) {
    console.error("[api/live-buses] Firebase write failed:", err?.message || err);
    return json({ error: "Live GPS write failed. Try again in a moment." }, 502);
  }

  return json({ ok: true, busId: frame.busId, updatedAt: frame.updatedAt });
}
