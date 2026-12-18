// Shared constants for AIET Bus Tracking

export const APP_NAME = "AIET Bus Tracking";
export const APP_TAGLINE = "Live college bus tracking for AIET";
export const INSTITUTION = "Avanthi Institute of Engineering and Technology";
export const INSTITUTION_SHORT = "AIET";
export const CAMPUS_TITLE = "Avanthi Institute of Engineering and Technology, Tagarapuvalasa";
export const CAMPUS_ADDRESS = "Tagarapuvalasa, Bheemunipatnam, Visakhapatnam, Andhra Pradesh 531162";

// Campus location (from the official Google Maps pin)
export const CAMPUS = {
  lat: 17.9422,
  lng: 83.42125,
  name: "Avanthi Institute of Engineering & Technology",
};

// Live-tracking timing rules (docs/RULES.md)
export const GPS_BROADCAST_INTERVAL_MS = 3000;
export const STALE_AFTER_MS = 30000;

// ETA model
export const DEFAULT_BUS_SPEED_KMH = 26; // urban bus average fallback
export const MIN_MOVING_SPEED_KMH = 6; // below this we assume stop / traffic and use the fallback
export const MAX_SPEED_KMH = 70;
export const ARRIVED_RADIUS_KM = 0.25;

// Demo drive simulator (accelerated live demo along the real route)
export const DEMO_SIM_DURATION_MS = 4 * 60 * 1000; // 4 minutes source → campus

// Role based routing
export const ROLE_HOME = {
  bus: "/bus",
  student: "/student",
  admin: "/drivers",
};

export const ROLE_LABEL = {
  bus: "Bus account",
  student: "Student",
  admin: "Transport admin",
};

// Map tiles (free, no API key — docs/RULES.md)
export const OSM_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

export const LIVE_CHANNEL_NAME = "aiet-live-buses";
export const LIVE_STORAGE_KEY = "aiet.live_buses.v1";
export const PREVIEW_SESSION_KEY = "aiet.preview.session.v1";
export const PREVIEW_DRIVERS_KEY = "aiet.preview.drivers.v1";
export const PREVIEW_BUS_DRIVERS_KEY = "aiet.preview.bus-drivers.v1";

export const DEMO_PASSWORD_FALLBACK = "AietBus@2026";
