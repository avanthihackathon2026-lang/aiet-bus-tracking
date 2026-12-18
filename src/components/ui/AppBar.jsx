"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BusFront,
  Contact,
  LogOut,
  Map as MapIcon,
  Navigation,
} from "lucide-react";
import Logo from "@/components/ui/Logo";
import { useAuth } from "@/components/providers/AuthProvider";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/constants";
import { initials } from "@/lib/format";

const NAV_BY_ROLE = {
  bus: [
    { href: "/bus", label: "Trip Console", short: "Trip", icon: BusFront },
    { href: "/drivers", label: "Drivers", short: "Drivers", icon: Contact },
    { href: "/fleet", label: "Fleet Map", short: "Fleet", icon: MapIcon },
  ],
  student: [
    { href: "/student", label: "My Bus", short: "My Bus", icon: Navigation },
    { href: "/fleet", label: "All Buses", short: "All Buses", icon: MapIcon },
  ],
  admin: [
    { href: "/drivers", label: "Drivers", short: "Drivers", icon: Contact },
    { href: "/fleet", label: "Fleet Map", short: "Fleet", icon: MapIcon },
  ],
};

export default function AppBar() {
  const { profile, isPreview, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const role = profile?.role || "student";
  const links = useMemo(() => NAV_BY_ROLE[role] || [], [role]);
  const home = ROLE_HOME[role] || "/";

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.replace("/login");
    } catch {
      setSigningOut(false);
    }
  };

  return (
    <>
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <Logo variant="dark" size="sm" href={home} />
          <nav className="app-nav" aria-label="Primary">
            {links.map((link) => {
              const Icon = link.icon;
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className="app-nav-link"
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={16} strokeWidth={2} aria-hidden="true" />
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="app-topbar-right">
            {isPreview ? (
              <span className="badge badge-amber" title="Running on built-in demo data (no backend keys)">
                Preview
              </span>
            ) : null}
            <div className="app-user">
              <span className="avatar avatar-sm avatar-navy" aria-hidden="true">
                {initials(profile?.full_name || profile?.email)}
              </span>
              <span style={{ minWidth: 0 }}>
                <span className="app-user-name" style={{ display: "block" }}>
                  {profile?.full_name || profile?.email || "Account"}
                </span>
                <span className="app-user-role" style={{ display: "block" }}>
                  {ROLE_LABEL[role] || role}
                </span>
              </span>
            </div>
            <button
              type="button"
              className="icon-btn app-signout"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label="Sign out"
              title="Sign out"
            >
              {signingOut ? (
                <span className="spinner" style={{ width: 16, height: 16 }} aria-hidden="true" />
              ) : (
                <LogOut size={19} strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <nav className="app-bottom-nav" aria-label="Primary mobile">
        {links.map((link) => {
          const Icon = link.icon;
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className="app-bottom-link"
              aria-current={active ? "page" : undefined}
            >
              <Icon size={21} strokeWidth={2} aria-hidden="true" />
              {link.short}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
