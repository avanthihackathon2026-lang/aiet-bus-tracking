// Authentication service — Supabase Auth in production, demo accounts in preview mode.
import { isSupabaseConfigured, supabase } from "./supabaseClient";
import { PREVIEW_SESSION_KEY } from "./constants";
import { DEMO_ACCOUNTS, DEMO_ADMIN_ACCOUNT, DEMO_PASSWORD } from "./demoSeed";
import { nameFromEmail } from "./format";

export const isPreviewMode = !isSupabaseConfigured;

const PREVIEW_AUTH_EVENT = "aiet-preview-auth";

function previewProfileFor(emailRaw) {
  const email = String(emailRaw || "").trim().toLowerCase();
  if (!email) return null;
  if (email === DEMO_ADMIN_ACCOUNT.email) {
    return {
      user: { id: "preview-admin", email: DEMO_ADMIN_ACCOUNT.email },
      profile: {
        id: "preview-admin",
        role: "admin",
        full_name: DEMO_ADMIN_ACCOUNT.full_name,
        phone: null,
        email: DEMO_ADMIN_ACCOUNT.email,
      },
    };
  }
  const account = DEMO_ACCOUNTS.find((a) => a.email.toLowerCase() === email);
  if (!account) return null;
  const labelParts = account.label.split(" • ");
  const fullName = account.role === "bus" ? `${labelParts[0] || "Bus"} Console` : labelParts[0] || nameFromEmail(email);
  const id = `preview-${account.email.split("@")[0]}`;
  return {
    user: { id, email: account.email },
    profile: {
      id,
      role: account.role,
      full_name: fullName,
      phone: null,
      email: account.email,
      preview_bus_id: account.role === "bus" ? account.bus_id : undefined,
    },
  };
}

// Preview sessions are tab-scoped (sessionStorage) to mirror the real Supabase client,
// so a driver tab and a student tab can be signed in side by side for the live demo.
export function readPreviewSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PREVIEW_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.user?.email || !parsed?.profile?.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writePreviewSession(session) {
  if (typeof window === "undefined") return;
  if (session) window.sessionStorage.setItem(PREVIEW_SESSION_KEY, JSON.stringify(session));
  else window.sessionStorage.removeItem(PREVIEW_SESSION_KEY);
  window.dispatchEvent(new CustomEvent(PREVIEW_AUTH_EVENT));
}

export function onPreviewAuthChange(callback) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(PREVIEW_AUTH_EVENT, handler);
  return () => {
    window.removeEventListener(PREVIEW_AUTH_EVENT, handler);
  };
}

/** Convert raw Supabase auth errors into clear, actionable copy. */
export function friendlyAuthError(error) {
  const raw = String(error?.message || error || "").toLowerCase();
  if (raw.includes("invalid login credentials")) {
    return "Email or password is incorrect. Check both and try again.";
  }
  if (raw.includes("email not confirmed")) {
    return "This email is not confirmed yet. Check your inbox or contact the transport office.";
  }
  if (raw.includes("too many") || raw.includes("rate limit")) {
    return "Too many sign-in attempts. Wait a minute and try again.";
  }
  if (raw.includes("failed to fetch") || raw.includes("network") || raw.includes("fetch")) {
    return "Can't reach the sign-in service. Check your internet connection and try again.";
  }
  if (raw.includes("invalid email")) {
    return "Enter a valid email address.";
  }
  return error?.message || "Sign-in failed. Please try again.";
}

async function fetchProfileForUser(user) {
  if (!supabase) {
    const preview = previewProfileFor(user.email);
    return preview?.profile || null;
  }
  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, phone")
    .eq("id", user.id)
    .maybeSingle();

  if (!error && data) {
    return { ...data, email: user.email || "" };
  }
  // Fallback to auth metadata so a missing profile row never locks a user out
  const meta = user.user_metadata || {};
  const role = ["bus", "student", "admin"].includes(meta.role) ? meta.role : "student";
  return {
    id: user.id,
    role,
    full_name: meta.full_name || nameFromEmail(user.email),
    phone: meta.phone || null,
    email: user.email || "",
  };
}

export { fetchProfileForUser };

/**
 * Sign in with email + password.
 * Returns { user, profile } on success; throws Error(friendlyMessage) on failure.
 */
export async function signInWithEmail(emailRaw, password) {
  const email = String(emailRaw || "").trim().toLowerCase();

  if (!isSupabaseConfigured) {
    if (password !== DEMO_PASSWORD) {
      throw new Error("Email or password is incorrect. Check both and try again.");
    }
    const preview = previewProfileFor(email);
    if (!preview) {
      throw new Error("No demo account matches that email. Use one of the demo logins listed below.");
    }
    writePreviewSession(preview);
    return preview;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendlyAuthError(error));
  const profile = await fetchProfileForUser(data.user);
  return { user: data.user, profile };
}

export async function signOutUser() {
  if (!isSupabaseConfigured) {
    writePreviewSession(null);
    return;
  }
  // scope "local": end this tab's session only — don't revoke the same account elsewhere.
  await supabase.auth.signOut({ scope: "local" });
}

export async function requestPasswordReset(emailRaw) {
  const email = String(emailRaw || "").trim().toLowerCase();
  if (!isSupabaseConfigured) {
    return { preview: true };
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: typeof window !== "undefined" ? `${window.location.origin}/login` : undefined,
  });
  if (error) throw new Error(friendlyAuthError(error));
  return { preview: false };
}

/** Demo accounts for the login page quick-fill panel. */
export function getDemoAccounts() {
  const pick = (email) => DEMO_ACCOUNTS.find((a) => a.email === email);
  const featured = [pick("bus01@aietbustracking.app"), pick("bus04@aietbustracking.app"), pick("student01@aietbustracking.app"), pick("student04@aietbustracking.app")].filter(Boolean);
  return {
    password: DEMO_PASSWORD,
    featured,
    all: DEMO_ACCOUNTS,
    admin: DEMO_ADMIN_ACCOUNT,
  };
}
