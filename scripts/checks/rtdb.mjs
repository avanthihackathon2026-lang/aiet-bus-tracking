// Shared Firebase RTDB helpers for the local CDP checks.
// Uses the server-only service account from .env (via scripts/env.mjs) to seed,
// age, or clean up telemetry frames, and the public REST API for reads.
import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { loadEnv } from "../env.mjs";

loadEnv();

export const RTDB_URL = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "";
const RAW_KEY = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "";

export const isRtdbConfigured = Boolean(RTDB_URL && RAW_KEY);

export function getRtdb() {
  if (!isRtdbConfigured) return null;
  if (getApps().length) return getDatabase(getApp());
  const parsed = JSON.parse(RAW_KEY.trim());
  if (typeof parsed.private_key === "string" && !parsed.private_key.includes("\n")) {
    parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
  }
  const app = initializeApp({ credential: cert(parsed), databaseURL: RTDB_URL });
  return getDatabase(app);
}

export async function readRtdb(path) {
  if (!RTDB_URL) return null;
  try {
    const res = await fetch(`${RTDB_URL}/${path}.json`, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function writeRtdb(path, value) {
  const db = getRtdb();
  if (!db) return false;
  await db.ref(path).set(value);
  return true;
}

export async function updateRtdb(path, patch) {
  const db = getRtdb();
  if (!db) return false;
  await db.ref(path).update(patch);
  return true;
}

export async function removeRtdb(path) {
  const db = getRtdb();
  if (!db) return false;
  await db.ref(path).remove();
  return true;
}

export async function closeRtdb() {
  if (!getApps().length) return;
  await getApp().delete().catch(() => {});
}
