"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { ROLE_HOME } from "@/lib/constants";
import BootScreen from "@/components/ui/BootScreen";

/**
 * Route guard for authenticated pages.
 * Usage: <RequireAuth allow={["bus"]}> ... </RequireAuth>
 */
export default function RequireAuth({ allow, children }) {
  const { user, profile, loading } = useAuth();
  const router = useRouter();
  const role = profile?.role;
  const isAllowed = !allow || (role && allow.includes(role));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (profile && !isAllowed) {
      router.replace(ROLE_HOME[role] || "/login");
    }
  }, [loading, user, profile, isAllowed, role, router]);

  if (loading) {
    return <BootScreen label="Checking your session…" />;
  }
  if (!user) {
    return <BootScreen label="Redirecting to sign in…" />;
  }
  if (!profile) {
    return <BootScreen label="Loading your profile…" />;
  }
  if (!isAllowed) {
    return <BootScreen label="Taking you to your dashboard…" />;
  }
  return children;
}
