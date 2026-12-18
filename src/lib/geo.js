// Shared geospatial + ETA helpers (single source of truth per docs/RULES.md)
import {
  ARRIVED_RADIUS_KM,
  DEFAULT_BUS_SPEED_KMH,
  MAX_SPEED_KMH,
  MIN_MOVING_SPEED_KMH,
  STALE_AFTER_MS,
} from "./constants";

const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

/** Coordinate validation: finite numbers within valid lat/lng ranges. */
export function isValidCoord(lat, lng) {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** Great-circle distance between two {lat,lng} or [lat,lng] points, in km. */
export function haversineKm(a, b) {
  const [lat1, lng1] = Array.isArray(a) ? a : [a.lat, a.lng];
  const [lat2, lng2] = Array.isArray(b) ? b : [b.lat, b.lng];
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing (degrees, 0 = north) from point a → b. */
export function bearing(a, b) {
  const [lat1, lng1] = Array.isArray(a) ? a : [a.lat, a.lng];
  const [lat2, lng2] = Array.isArray(b) ? b : [b.lat, b.lng];
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Cumulative distance table for a polyline [[lat,lng], ...].
 * Returns { points, cumKm, totalKm }.
 */
export function buildRouteMetrics(polyline) {
  const points = Array.isArray(polyline) ? polyline.filter((p) => Array.isArray(p) && isValidCoord(p[0], p[1])) : [];
  const cumKm = [0];
  for (let i = 1; i < points.length; i++) {
    cumKm.push(cumKm[i - 1] + haversineKm(points[i - 1], points[i]));
  }
  return { points, cumKm, totalKm: cumKm[cumKm.length - 1] || 0 };
}

/** Position + heading at fraction t (0..1) along the route. */
export function pointAtFraction(metrics, t) {
  const { points, cumKm, totalKm } = metrics;
  if (!points.length) return null;
  if (points.length === 1 || totalKm === 0) {
    return { lat: points[0][0], lng: points[0][1], heading: 0, index: 0 };
  }
  const target = Math.max(0, Math.min(1, t)) * totalKm;
  // Binary search for the segment containing target distance
  let lo = 0;
  let hi = cumKm.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumKm[mid] <= target) lo = mid;
    else hi = mid;
  }
  const segLen = cumKm[hi] - cumKm[lo];
  const f = segLen > 0 ? (target - cumKm[lo]) / segLen : 0;
  const [aLat, aLng] = points[lo];
  const [bLat, bLng] = points[hi];
  const lat = aLat + (bLat - aLat) * f;
  const lng = aLng + (bLng - aLng) * f;
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    heading: Math.round(bearing(points[lo], points[hi])),
    index: lo,
  };
}

/**
 * Project a point onto the route polyline.
 * Returns { fraction, distanceKm, lat, lng } where fraction is the position along
 * the route (0..1) nearest to the given point.
 */
export function projectPointOnRoute(metrics, point) {
  const { points, cumKm, totalKm } = metrics;
  if (!points.length) return { fraction: 0, distanceKm: Infinity, lat: point.lat, lng: point.lng };
  if (points.length === 1 || totalKm === 0) {
    return {
      fraction: 0,
      distanceKm: haversineKm(point, points[0]),
      lat: points[0][0],
      lng: points[0][1],
    };
  }
  let best = { fraction: 0, distanceKm: Infinity, lat: points[0][0], lng: points[0][1] };
  // Local planar approximation is accurate enough at city scale
  const kmPerLat = 110.574;
  const kmPerLng = 111.32 * Math.cos(toRad(point.lat));
  const px = point.lng * kmPerLng;
  const py = point.lat * kmPerLat;
  for (let i = 0; i < points.length - 1; i++) {
    const [aLat, aLng] = points[i];
    const [bLat, bLng] = points[i + 1];
    const ax = aLng * kmPerLng;
    const ay = aLat * kmPerLat;
    const bx = bLng * kmPerLng;
    const by = bLat * kmPerLat;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let u = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    u = Math.max(0, Math.min(1, u));
    const cx = ax + dx * u;
    const cy = ay + dy * u;
    const dist = Math.hypot(px - cx, py - cy);
    if (dist < best.distanceKm) {
      const segKm = cumKm[i + 1] - cumKm[i];
      best = {
        fraction: (cumKm[i] + segKm * u) / totalKm,
        distanceKm: dist,
        lat: aLat + (bLat - aLat) * u,
        lng: aLng + (bLng - aLng) * u,
      };
    }
  }
  return best;
}

/** True if telemetry is older than the stale threshold (or missing). */
export function isStale(telemetry, now = Date.now()) {
  if (!telemetry || !telemetry.updatedAt) return true;
  return now - telemetry.updatedAt > STALE_AFTER_MS;
}

/** Speed in km/h from telemetry (m/s → km/h), validated. */
export function telemetrySpeedKmh(telemetry) {
  const mps = Number(telemetry?.speed);
  if (!Number.isFinite(mps) || mps < 0) return 0;
  return Math.min(MAX_SPEED_KMH, mps * 3.6);
}

/**
 * Compute live ETA to a student's boarding stop.
 *
 * Returns:
 *  { status: "not_started" | "stale" | "arriving" | "arrived" | "passed",
 *    etaMinutes, remainingKm, busFraction, stopFraction, progress (0..1) }
 */
export function computeEta({ telemetry, stop, metrics, now = Date.now() }) {
  const base = {
    status: "not_started",
    etaMinutes: null,
    remainingKm: null,
    busFraction: 0,
    stopFraction: null,
    progress: 0,
    staleAgeMs: 0,
  };
  if (!stop || !isValidCoord(stop.lat, stop.lng) || !metrics || !metrics.points.length) return base;
  const stopProj = projectPointOnRoute(metrics, stop);
  base.stopFraction = stopProj.fraction;

  if (!telemetry || typeof telemetry.updatedAt !== "number") return base;
  if (!telemetry.isLive) return base;
  if (isStale(telemetry, now)) {
    return { ...base, status: "stale", staleAgeMs: now - telemetry.updatedAt };
  }
  if (!isValidCoord(telemetry.lat, telemetry.lng)) return base;

  const busProj = projectPointOnRoute(metrics, { lat: telemetry.lat, lng: telemetry.lng });
  const busFraction = busProj.fraction;
  const distToStopKm = haversineKm({ lat: telemetry.lat, lng: telemetry.lng }, stop);
  const remainingKm = Math.max(0, (stopProj.fraction - busFraction) * metrics.totalKm);
  const progress = stopProj.fraction > 0 ? Math.min(1, busFraction / stopProj.fraction) : 0;

  // Arrived: bus is physically close to the stop
  if (distToStopKm <= ARRIVED_RADIUS_KM) {
    return {
      ...base,
      status: "arrived",
      etaMinutes: 0,
      remainingKm: Number(distToStopKm.toFixed(2)),
      busFraction,
      progress: 1,
    };
  }

  // Bus is past the stop along the route (by a meaningful margin) → already crossed it
  const passedMargin = Math.max(0.004, 0.12 / Math.max(metrics.totalKm, 1)); // ~120 m or 0.4%
  if (busFraction > stopProj.fraction + passedMargin) {
    return {
      ...base,
      status: "passed",
      etaMinutes: null,
      remainingKm: 0,
      busFraction,
      progress: 1,
    };
  }

  // Arriving: ETA from remaining route distance + current/fallback speed
  const isDemo = telemetry.source === "demo";
  const liveKmh = isDemo ? demoSpeedKmh(telemetry) : telemetrySpeedKmh(telemetry);
  let effectiveKmh;
  if (isDemo) {
    // Demo drive runs on a compressed clock; its speed matches its own simulated pace
    // so the ETA counts down in real time and hits zero exactly on arrival.
    effectiveKmh = Math.max(liveKmh, 1);
  } else if (liveKmh >= MIN_MOVING_SPEED_KMH) {
    // Blend with the urban fallback so a brief slow-down does not inflate the ETA
    effectiveKmh = liveKmh * 0.6 + DEFAULT_BUS_SPEED_KMH * 0.4;
  } else {
    effectiveKmh = DEFAULT_BUS_SPEED_KMH;
  }
  const hours = remainingKm / Math.max(effectiveKmh, 1);
  const etaMinutes = Math.max(1, Math.round(hours * 60));
  return {
    ...base,
    status: "arriving",
    etaMinutes,
    remainingKm: Number(remainingKm.toFixed(1)),
    busFraction,
    progress,
  };
}

/** Demo telemetry carries its own (compressed-clock) speed without an upper clamp. */
export function demoSpeedKmh(telemetry) {
  const mps = Number(telemetry?.speed);
  if (!Number.isFinite(mps) || mps < 0) return 0;
  return mps * 3.6;
}

/** Simulated bus telemetry at route fraction t (demo drive). */
export function simulateTelemetry({ metrics, bus, t, now = Date.now(), durationMs = 240000 }) {
  const pos = pointAtFraction(metrics, t);
  if (!pos) return null;
  const totalSec = durationMs / 1000;
  const distanceKm = metrics.totalKm;
  // Speed matches the real simulated pace along the route so the ETA shown to students
  // counts down consistently with what they see on the map.
  const avgKmh = distanceKm > 0 ? (distanceKm / totalSec) * 3600 : 0;
  const speedMs = avgKmh / 3.6;
  return {
    busId: bus.id,
    busNumber: bus.bus_number,
    isLive: true,
    lat: pos.lat,
    lng: pos.lng,
    speed: Number(speedMs.toFixed(2)),
    heading: pos.heading,
    updatedAt: now,
    source: "demo",
  };
}

/** Integers like 8 look nicer as 08 in mono labels. */
export function pad2(n) {
  return String(n).padStart(2, "0");
}
