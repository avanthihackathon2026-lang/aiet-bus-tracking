// Data access layer.
// Production: Supabase Postgres (RLS enforced).
// Preview mode (no Supabase keys): local demo seed + localStorage for driver edits.
import { isSupabaseConfigured, supabase } from "./supabaseClient";
import {
  PREVIEW_BUS_DRIVERS_KEY,
  PREVIEW_DRIVERS_KEY,
} from "./constants";
import {
  DEMO_BUSES,
  DEMO_DRIVERS,
  DEMO_STUDENTS,
  DEMO_ACCOUNTS,
} from "./demoSeed";
import { isPreviewMode } from "./authService";

const BUS_SELECT =
  "id, bus_number, route_name, route_label, route_polyline, driver_id, " +
  "driver:drivers(id, full_name, phone, photo_url, license_number, is_active), " +
  "stops(id, bus_id, name, lat, lng, sequence_order)";

const DEMO_DRIVER_MAP = new Map(DEMO_DRIVERS.map((d) => [d.id, d]));

function normalizeBus(row) {
  if (!row) return null;
  const driverRaw = row.driver;
  const driver = Array.isArray(driverRaw) ? driverRaw[0] || null : driverRaw || null;
  const stops = Array.isArray(row.stops)
    ? [...row.stops].sort((a, b) => a.sequence_order - b.sequence_order)
    : [];
  return {
    id: row.id,
    bus_number: row.bus_number,
    route_name: row.route_name,
    route_label: row.route_label || "",
    route_polyline: Array.isArray(row.route_polyline) ? row.route_polyline : [],
    driver_id: row.driver_id || null,
    driver,
    stops,
  };
}

// ── Preview-mode local storage helpers ───────────────────────
function readJson(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key, value) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors in preview mode */
  }
}

function previewDrivers() {
  const stored = readJson(PREVIEW_DRIVERS_KEY, null);
  if (Array.isArray(stored)) return stored;
  const initial = DEMO_DRIVERS.map((d) => ({ ...d }));
  writeJson(PREVIEW_DRIVERS_KEY, initial);
  return initial;
}

function previewBusDriverMap() {
  const stored = readJson(PREVIEW_BUS_DRIVERS_KEY, null);
  if (stored && typeof stored === "object") return stored;
  const initial = {};
  for (const bus of DEMO_BUSES) initial[bus.id] = bus.driver_id;
  writeJson(PREVIEW_BUS_DRIVERS_KEY, initial);
  return initial;
}

function previewBusesWithDrivers() {
  const drivers = previewDrivers();
  const map = previewBusDriverMap();
  return DEMO_BUSES.map((bus) => {
    const driverId = Object.prototype.hasOwnProperty.call(map, bus.id) ? map[bus.id] : bus.driver_id;
    const driver = drivers.find((d) => d.id === driverId) || null;
    return {
      id: bus.id,
      bus_number: bus.bus_number,
      route_name: bus.route_name,
      route_label: bus.route_label,
      route_polyline: bus.route_polyline,
      driver_id: driver ? driver.id : null,
      driver: driver ? { ...driver } : null,
      stops: bus.stops.map((s) => ({ ...s })),
    };
  }).sort((a, b) => a.bus_number.localeCompare(b.bus_number));
}

// ── Buses ─────────────────────────────────────────────────────
export async function fetchBuses() {
  if (isPreviewMode) return previewBusesWithDrivers();
  const { data, error } = await supabase
    .from("buses")
    .select(BUS_SELECT)
    .order("bus_number", { ascending: true });
  if (error) throw new Error(`Could not load buses: ${error.message}`);
  return (data || []).map(normalizeBus);
}

export async function fetchBusById(busId) {
  if (isPreviewMode) {
    return previewBusesWithDrivers().find((b) => b.id === busId) || null;
  }
  const { data, error } = await supabase
    .from("buses")
    .select(BUS_SELECT)
    .eq("id", busId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the bus: ${error.message}`);
  return normalizeBus(data);
}

/** Bus linked to the logged-in bus account. */
export async function fetchBusForAccount(user) {
  if (!user) return null;
  if (isPreviewMode) {
    const email = String(user.email || "").toLowerCase();
    const acc = DEMO_ACCOUNTS.find((a) => a.email === email && a.role === "bus");
    if (!acc) return null;
    return previewBusesWithDrivers().find((b) => b.id === acc.bus_id) || null;
  }
  const { data, error } = await supabase
    .from("buses")
    .select(BUS_SELECT)
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (error) throw new Error(`Could not load your bus: ${error.message}`);
  return normalizeBus(data);
}

// ── Students ──────────────────────────────────────────────────
export async function fetchStudentsForBus(busId) {
  if (isPreviewMode) {
    const bus = DEMO_BUSES.find((b) => b.id === busId);
    const stopMap = new Map((bus?.stops || []).map((s) => [s.id, s]));
    return DEMO_STUDENTS.filter((s) => s.bus_id === busId)
      .map((s) => {
        const stop = stopMap.get(s.stop_id);
        return {
          id: s.id,
          full_name: s.full_name,
          phone: s.phone,
          roll_number: s.roll_number,
          bus_id: s.bus_id,
          stop_id: s.stop_id,
          stop_name: stop?.name || "Unassigned",
          stop_sequence: stop?.sequence_order ?? 999,
        };
      })
      .sort((a, b) => a.stop_sequence - b.stop_sequence || a.full_name.localeCompare(b.full_name));
  }
  const { data, error } = await supabase
    .from("students")
    .select(
      "id, full_name, phone, roll_number, bus_id, stop_id, stop:stops(id, name, sequence_order)"
    )
    .eq("bus_id", busId)
    .order("full_name", { ascending: true });
  if (error) throw new Error(`Could not load students: ${error.message}`);
  return (data || [])
    .map((row) => {
      const stop = Array.isArray(row.stop) ? row.stop[0] : row.stop;
      return {
        id: row.id,
        full_name: row.full_name,
        phone: row.phone,
        roll_number: row.roll_number,
        bus_id: row.bus_id,
        stop_id: row.stop_id,
        stop_name: stop?.name || "Unassigned",
        stop_sequence: stop?.sequence_order ?? 999,
      };
    })
    .sort((a, b) => a.stop_sequence - b.stop_sequence || a.full_name.localeCompare(b.full_name));
}

/** Student record (with boarding stop) for the logged-in student account. */
export async function fetchMyStudentRecord(user) {
  if (!user) return null;
  if (isPreviewMode) {
    const email = String(user.email || "").toLowerCase();
    const s = DEMO_STUDENTS.find((st) => st.email && st.email.toLowerCase() === email);
    if (!s) return null;
    const bus = DEMO_BUSES.find((b) => b.id === s.bus_id);
    const stop = bus?.stops.find((st) => st.id === s.stop_id) || null;
    return {
      id: s.id,
      full_name: s.full_name,
      phone: s.phone,
      roll_number: s.roll_number,
      bus_id: s.bus_id,
      stop_id: s.stop_id,
      stop: stop ? { id: stop.id, name: stop.name, lat: stop.lat, lng: stop.lng, sequence_order: stop.sequence_order } : null,
    };
  }
  const { data, error } = await supabase
    .from("students")
    .select(
      "id, full_name, phone, roll_number, bus_id, stop_id, stop:stops(id, name, lat, lng, sequence_order)"
    )
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (error) throw new Error(`Could not load your student profile: ${error.message}`);
  if (!data) return null;
  const stop = Array.isArray(data.stop) ? data.stop[0] : data.stop;
  return {
    id: data.id,
    full_name: data.full_name,
    phone: data.phone,
    roll_number: data.roll_number,
    bus_id: data.bus_id,
    stop_id: data.stop_id,
    stop: stop || null,
  };
}

// ── Drivers CRUD ──────────────────────────────────────────────
export async function fetchDrivers() {
  if (isPreviewMode) {
    const drivers = previewDrivers();
    const buses = previewBusesWithDrivers();
    return drivers
      .map((d) => ({
        ...d,
        buses: buses
          .filter((b) => b.driver_id === d.id)
          .map((b) => ({ id: b.id, bus_number: b.bus_number, route_label: b.route_label })),
      }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }
  const [{ data: drivers, error: dErr }, { data: buses, error: bErr }] = await Promise.all([
    supabase.from("drivers").select("*").order("full_name", { ascending: true }),
    supabase.from("buses").select("id, bus_number, route_label, driver_id").order("bus_number"),
  ]);
  if (dErr) throw new Error(`Could not load drivers: ${dErr.message}`);
  if (bErr) throw new Error(`Could not load buses: ${bErr.message}`);
  return (drivers || []).map((d) => ({
    ...d,
    buses: (buses || [])
      .filter((b) => b.driver_id === d.id)
      .map((b) => ({ id: b.id, bus_number: b.bus_number, route_label: b.route_label })),
  }));
}

function cleanDriverPayload(payload) {
  return {
    full_name: String(payload.full_name || "").trim(),
    phone: String(payload.phone || "").trim(),
    photo_url: payload.photo_url ? String(payload.photo_url).trim() : null,
    license_number: payload.license_number ? String(payload.license_number).trim() : null,
    is_active: payload.is_active !== false,
  };
}

function previewId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `driver-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createDriver(payload, busId = null) {
  const clean = cleanDriverPayload(payload);
  if (isPreviewMode) {
    const list = previewDrivers();
    const driver = { id: previewId(), ...clean, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    list.push(driver);
    writeJson(PREVIEW_DRIVERS_KEY, list);
    if (busId) await assignDriverToBus(busId, driver.id);
    return driver;
  }
  const { data, error } = await supabase.from("drivers").insert(clean).select().single();
  if (error) throw new Error(`Could not add driver: ${error.message}`);
  if (busId) await assignDriverToBus(busId, data.id);
  return data;
}

export async function updateDriver(id, payload, busId = undefined) {
  const clean = cleanDriverPayload(payload);
  if (isPreviewMode) {
    const list = previewDrivers();
    const idx = list.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error("Driver not found.");
    const updated = { ...list[idx], ...clean, updated_at: new Date().toISOString() };
    list[idx] = updated;
    writeJson(PREVIEW_DRIVERS_KEY, list);
    if (busId !== undefined) await assignDriverToBus(busId, id);
    return updated;
  }
  const { data, error } = await supabase
    .from("drivers")
    .update({ ...clean, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(`Could not update driver: ${error.message}`);
  if (busId !== undefined) await assignDriverToBus(busId, id);
  return data;
}

export async function deleteDriver(id) {
  if (isPreviewMode) {
    const list = previewDrivers().filter((d) => d.id !== id);
    writeJson(PREVIEW_DRIVERS_KEY, list);
    const map = previewBusDriverMap();
    for (const [busId, driverId] of Object.entries(map)) {
      if (driverId === id) delete map[busId];
    }
    writeJson(PREVIEW_BUS_DRIVERS_KEY, map);
    return;
  }
  const { error } = await supabase.from("drivers").delete().eq("id", id);
  if (error) throw new Error(`Could not delete driver: ${error.message}`);
}

/**
 * Assign a driver to a bus (or pass null to unassign).
 * Because buses.driver_id is a single FK, assigning replaces the bus's previous driver.
 */
export async function assignDriverToBus(busId, driverId) {
  if (isPreviewMode) {
    const map = previewBusDriverMap();
    if (driverId) map[busId] = driverId;
    else delete map[busId];
    writeJson(PREVIEW_BUS_DRIVERS_KEY, map);
    return;
  }
  const { error } = await supabase.from("buses").update({ driver_id: driverId || null }).eq("id", busId);
  if (error) throw new Error(`Could not update bus assignment: ${error.message}`);
}

/**
 * Keep the one-driver-per-bus model when moving a driver.
 * Releases every other bus currently pointing at this driver, then assigns
 * `busId` (or leaves them unassigned when `busId` is null/empty).
 * `allBuses` should be the freshly loaded fleet (`fetchBuses()`).
 */
export async function setDriverBusAssignment(driverId, busId, allBuses = []) {
  if (!driverId) throw new Error("Choose a driver first.");
  const target = busId || null;
  const released = [];
  for (const bus of allBuses) {
    if (bus.driver_id === driverId && bus.id !== target) {
      await assignDriverToBus(bus.id, null);
      released.push(bus.id);
    }
  }
  if (target) await assignDriverToBus(target, driverId);
  return { assigned: target, released };
}

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const PREVIEW_PHOTO_BYTES = 1.5 * 1024 * 1024;

export async function uploadDriverPhoto(file) {
  if (!file) throw new Error("Choose a photo file first.");
  if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
    throw new Error("Photo must be a PNG, JPG, WEBP or GIF image.");
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new Error("Photo is too large. Choose an image under 4 MB.");
  }
  if (isPreviewMode) {
    if (file.size > PREVIEW_PHOTO_BYTES) {
      throw new Error("In preview mode, choose an image under 1.5 MB (or paste a photo URL).");
    }
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read that image file."));
      reader.readAsDataURL(file);
    });
  }
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `driver-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from("driver-photos").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error(`Photo upload failed: ${error.message}`);
  const { data } = supabase.storage.from("driver-photos").getPublicUrl(path);
  return data.publicUrl;
}

/** Re-export a preview driver lookup for legacy imports. */
export function getPreviewDriver(driverId) {
  return DEMO_DRIVER_MAP.get(driverId) || null;
}
