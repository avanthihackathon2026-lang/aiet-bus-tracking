"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  fetchProfileForUser,
  isPreviewMode,
  onPreviewAuthChange,
  readPreviewSession,
  signInWithEmail,
  signOutUser,
} from "@/lib/authService";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { nameFromEmail } from "@/lib/format";

const AuthContext = createContext(null);

function fallbackProfile(user) {
  return {
    id: user.id,
    role: "student",
    full_name: user.user_metadata?.full_name || nameFromEmail(user.email),
    phone: null,
    email: user.email || "",
  };
}

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, profile: null, loading: true });

  useEffect(() => {
    let active = true;

    // ── Built-in preview mode (no Supabase keys) ──────────────
    if (!isSupabaseConfigured) {
      const sync = () => {
        if (!active) return;
        const session = readPreviewSession();
        setState({
          user: session?.user ?? null,
          profile: session?.profile ?? null,
          loading: false,
        });
      };
      sync();
      const unsubscribe = onPreviewAuthChange(sync);
      return () => {
        active = false;
        unsubscribe();
      };
    }

    // ── Real Supabase auth ────────────────────────────────────
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const user = data?.session?.user ?? null;
        if (!user) {
          if (active) setState({ user: null, profile: null, loading: false });
          return;
        }
        let profile = null;
        try {
          profile = await fetchProfileForUser(user);
        } catch {
          profile = fallbackProfile(user);
        }
        if (active) setState({ user, profile: profile || fallbackProfile(user), loading: false });
      } catch {
        if (active) setState({ user: null, profile: null, loading: false });
      }
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange(() => {
      // Supabase broadcasts auth events to every tab in this browser. Sessions here are
      // tab-scoped (sessionStorage), so always re-read THIS tab's own session instead of
      // trusting another tab's payload — that keeps a driver tab and a student tab signed
      // in side by side for the live demo, and stops one tab's sign-out affecting the other.
      // Deferred with setTimeout so Supabase queries run outside the auth callback lock.
      setTimeout(async () => {
        if (!active) return;
        let ownUser = null;
        try {
          const { data } = await supabase.auth.getSession();
          ownUser = data?.session?.user ?? null;
        } catch {
          ownUser = null;
        }
        if (!ownUser) {
          if (active) setState({ user: null, profile: null, loading: false });
          return;
        }
        let profile = null;
        try {
          profile = await fetchProfileForUser(ownUser);
        } catch {
          profile = fallbackProfile(ownUser);
        }
        if (active) setState({ user: ownUser, profile: profile || fallbackProfile(ownUser), loading: false });
      }, 0);
    });

    return () => {
      active = false;
      subscription?.subscription?.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const result = await signInWithEmail(email, password);
    setState({ user: result.user, profile: result.profile, loading: false });
    return result;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await signOutUser();
    } finally {
      setState({ user: null, profile: null, loading: false });
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!state.user) return null;
    try {
      const profile = await fetchProfileForUser(state.user);
      setState((prev) => (prev.user ? { ...prev, profile: profile || prev.profile } : prev));
      return profile;
    } catch {
      return state.profile;
    }
  }, [state.user, state.profile]);

  const value = useMemo(
    () => ({
      user: state.user,
      profile: state.profile,
      loading: state.loading,
      isPreview: isPreviewMode,
      signIn,
      signOut,
      refreshProfile,
    }),
    [state.user, state.profile, state.loading, signIn, signOut, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
