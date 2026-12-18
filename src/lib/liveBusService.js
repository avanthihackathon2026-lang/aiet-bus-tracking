// Live bus telemetry service.
// Transport order:
//   1. Secure Next.js API route (Supabase JWT verified, Firebase Admin writes) — production path
//   2. Direct Firebase RTDB write — fallback when admin writer is not configured
//   3. Local channel (localStorage + BroadcastChannel) — built-in preview/demo mode & offline demos
import { LIVE_CHANNEL_NAME, LIVE_STORAGE_KEY } from "./constants";
import {
  directWriteLiveBus,
  isFirebaseConfigured,
  subscribeFirebaseLiveBuses,
} from "./firebaseClient";

const localListeners = new Set();
let channel = null;
let localBridgeAttached = false;

function hasWindow() {
  return typeof window !== "undefined";
}

function getChannel() {
  if (!hasWindow() || typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel(LIVE_CHANNEL_NAME);
    channel.onmessage = () => notifyLocalListeners();
  }
  return channel;
}

function notifyLocalListeners() {
  const snapshot = readLocalLiveBuses();
  for (const cb of localListeners) {
    try {
      cb(snapshot);
    } catch {
      /* listener errors must never break the channel */
    }
  }
}

function attachLocalBridge() {
  if (!hasWindow() || localBridgeAttached) return;
  localBridgeAttached = true;
  getChannel();
  window.addEventListener("storage", (event) => {
    if (event.key === LIVE_STORAGE_KEY) notifyLocalListeners();
  });
}

export function readLocalLiveBuses() {
  if (!hasWindow()) return {};
  try {
    const raw = window.localStorage.getItem(LIVE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLocalLiveBus(busId, payload) {
  if (!hasWindow()) return;
  const current = readLocalLiveBuses();
  const next = {
    ...current,
    [busId]: { ...payload, busId },
  };
  try {
    window.localStorage.setItem(LIVE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage may be full or blocked — the in-tab listeners still get the update */
  }
  try {
    getChannel()?.postMessage({ type: "live-update", busId });
  } catch {
    /* channel closed — ignore */
  }
  notifyLocalListeners();
}

function subscribeLocalLiveBuses(onData) {
  attachLocalBridge();
  localListeners.add(onData);
  // Emit current snapshot asynchronously so callers can finish mounting
  queueMicrotask(() => {
    if (localListeners.has(onData)) onData(readLocalLiveBuses());
  });
  return () => {
    localListeners.delete(onData);
  };
}

function normalizeTelemetry(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [busId, value] of Object.entries(raw)) {
    if (!value || typeof value !== "object") continue;
    const updatedAt = Number(value.updatedAt);
    const lat = Number(value.lat);
    const lng = Number(value.lng);
    out[busId] = {
      busId,
      busNumber: value.busNumber || "",
      isLive: Boolean(value.isLive),
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      speed: Number.isFinite(Number(value.speed)) ? Number(value.speed) : 0,
      heading: Number.isFinite(Number(value.heading)) ? Number(value.heading) : 0,
      updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
      source: value.source || "gps",
    };
  }
  return out;
}

/**
 * Subscribe to live positions for all buses.
 * Returns an unsubscribe function.
 */
export function subscribeLiveBuses(onData) {
  if (!hasWindow()) return () => {};

  if (isFirebaseConfigured) {
    let localUnsub = null;
    let fellBack = false;
    const unsubFirebase = subscribeFirebaseLiveBuses(
      (raw) => onData(normalizeTelemetry(raw)),
      (error) => {
        console.warn("[live] Firebase subscription failed, using local channel:", error?.message || error);
        if (!fellBack) {
          fellBack = true;
          localUnsub = subscribeLocalLiveBuses((raw) => onData(normalizeTelemetry(raw)));
        }
      }
    );
    return () => {
      unsubFirebase?.();
      localUnsub?.();
    };
  }

  return subscribeLocalLiveBuses((raw) => onData(normalizeTelemetry(raw)));
}

/**
 * Publish a telemetry frame for the logged-in bus.
 * Returns { transport: "server" | "firebase-direct" | "local" } (diagnostic only; not shown in the UI).
 */
export async function publishLiveBus({ busId, payload, accessToken }) {
  const frame = {
    busId,
    busNumber: payload.busNumber || "",
    isLive: Boolean(payload.isLive),
    lat: payload.lat,
    lng: payload.lng,
    speed: payload.speed ?? 0,
    heading: payload.heading ?? 0,
    updatedAt: payload.updatedAt ?? Date.now(),
    source: payload.source || "gps",
  };

  if (!hasWindow()) return { transport: "none" };

  if (!isFirebaseConfigured) {
    writeLocalLiveBus(busId, frame);
    return { transport: "local" };
  }

  if (accessToken) {
    let res;
    try {
      res = await fetch("/api/live-buses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(frame),
      });
    } catch {
      throw new Error("Could not reach the live GPS service. Check your internet connection.");
    }
    if (res.ok) return { transport: "server" };
    if (res.status !== 503) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Live update was rejected (${res.status}).`);
    }
    // 503 → admin writer not configured on the server; fall through to direct RTDB write
  }

  try {
    await directWriteLiveBus(busId, frame);
    return { transport: "firebase-direct" };
  } catch (err) {
    // Last resort: keep the demo alive on this device's local channel
    console.warn("[live] Direct Firebase write failed, writing locally:", err?.message || err);
    writeLocalLiveBus(busId, frame);
    return { transport: "local" };
  }
}
