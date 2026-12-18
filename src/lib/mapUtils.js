// Shared helpers for map markers + live state labels
import { CAMPUS } from "./constants";
import { isStale, isValidCoord } from "./geo";
import { isHttpUrl, initials } from "./format";

/**
 * Where should a bus marker sit?
 *  1. Its latest telemetry position (live, stale, or ended trip)
 *  2. Otherwise the start of its fixed route (source stop)
 *  3. Fallback: campus
 */
export function busPosition(bus, telemetry) {
  if (telemetry && isValidCoord(telemetry.lat, telemetry.lng)) return [telemetry.lat, telemetry.lng];
  const poly = Array.isArray(bus?.route_polyline) ? bus.route_polyline : [];
  if (poly.length && isValidCoord(poly[0][0], poly[0][1])) return [poly[0][0], poly[0][1]];
  const stops = Array.isArray(bus?.stops) ? bus.stops : [];
  if (stops.length && isValidCoord(stops[0].lat, stops[0].lng)) return [stops[0].lat, stops[0].lng];
  return [CAMPUS.lat, CAMPUS.lng];
}

/**
 * "live"   → sharing GPS and fresh (< 30s)
 * "stale"  → trip is flagged live but no update for > 30s
 * "ended"  → trip ended / location sharing stopped
 * "idle"   → no telemetry at all (trip not started)
 */
export function liveStateOf(telemetry, now = Date.now()) {
  if (!telemetry) return "idle";
  if (telemetry.isLive) return isStale(telemetry, now) ? "stale" : "live";
  return "ended";
}

export function liveStateLabel(state, telemetry, now = Date.now()) {
  switch (state) {
    case "live":
      return "Live now";
    case "stale":
      return `Signal lost · last seen ${timeAgoShort(telemetry?.updatedAt, now)}`;
    case "ended":
      return "Not sharing location";
    default:
      return "Trip not started";
  }
}

function timeAgoShort(ms, now = Date.now()) {
  if (!ms) return "a while ago";
  const diff = Math.max(0, now - Number(ms));
  if (diff < 60000) return `${Math.max(1, Math.floor(diff / 1000))}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

/** Avatar markup used inside Leaflet popup HTML (photo with initials fallback). */
export function popupAvatarHtml(driver) {
  const name = driver?.full_name || "Driver";
  const photo = isHttpUrl(driver?.photo_url) ? driver.photo_url : "";
  const img = photo
    ? `<img src="${escapeAttr(photo)}" alt="" loading="lazy" onerror="this.remove()" />`
    : "";
  return `<span class="pop-avatar" aria-hidden="true">${initials(name)}${img}</span>`;
}

function escapeAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
