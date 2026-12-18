"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { ROLE_HOME } from "@/lib/constants";
import BootScreen from "@/components/ui/BootScreen";

/** Root entry: send signed-in users to their role dashboard, everyone else to /login. */
export default function HomePage() {
  const { user, profile, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (user && profile) {
      router.replace(ROLE_HOME[profile.role] || "/student");
    } else {
      router.replace("/login");
    }
  }, [loading, user, profile, router]);

  return <BootScreen label="Opening AIET Bus Tracking…" />;
}
