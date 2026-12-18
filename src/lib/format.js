// Small formatting + escaping helpers

/** Escape untrusted text before inserting it into Leaflet popup HTML strings. */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Only allow safe tel: hrefs built from digits and a leading +. */
export function telHref(phone) {
  if (!phone) return "";
  const cleaned = String(phone).replace(/[^\d+]/g, "");
  return `tel:${cleaned}`;
}

/** Initials for avatar fallbacks: "Ananya Rao" → "AR". */
export function initials(name) {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** "just now", "12s ago", "3m ago", "2h ago". */
export function timeAgo(ms, now = Date.now()) {
  if (!ms) return "—";
  const diff = Math.max(0, now - Number(ms));
  if (diff < 3000) return "just now";
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

/** Friendly clock time, e.g. "8:42 AM". */
export function clockTime(ms) {
  if (!ms) return "—";
  try {
    return new Date(ms).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  } catch {
    return "—";
  }
}

/** Turn an email handle into a readable name: "bus01" → "Bus 01". */
export function nameFromEmail(email) {
  if (!email) return "Guest";
  const handle = String(email).split("@")[0];
  return handle
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/** Normalise a phone number for display: "+919848020001" → "+91 98480 20001". */
export function prettyPhone(phone) {
  if (!phone) return "—";
  const digits = String(phone).replace(/[^\d]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  return String(phone);
}

/** Driver photo fallback: hide broken images so initials show through. */
export function isHttpUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}
