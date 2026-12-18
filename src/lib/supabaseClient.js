import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

/**
 * True when Supabase keys are present. When false the app runs in built-in
 * preview mode (local demo data + demo accounts + local live-bus channel).
 */
export const isSupabaseConfigured = Boolean(
  url && anonKey && /^https?:\/\//i.test(url) && anonKey.length > 20
);

// Sessions are tab-scoped on purpose (sessionStorage):
//  • A driver tab and a student tab can stay signed in side by side in the same
//    browser for the two-tab live demo (local live channel syncs across tabs).
//  • On shared devices, signing in doesn't leak your account into another tab.
//  • Reloading a tab keeps you signed in; closing it ends the session.
const tabStorage = typeof window !== "undefined" ? window.sessionStorage : undefined;

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: tabStorage,
      },
    })
  : null;
