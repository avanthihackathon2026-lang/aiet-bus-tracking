"use client";

import { GraduationCap } from "lucide-react";
import AppBar from "@/components/ui/AppBar";
import { CAMPUS_TITLE } from "@/lib/constants";

/** Interior page frame: campus ribbon, navy top bar, mobile bottom nav, padded main region. */
export default function AppShell({ children, className = "" }) {
  return (
    <>
      <div className="campus-ribbon">
        <p className="campus-ribbon-inner">
          <GraduationCap size={14} strokeWidth={2.2} aria-hidden="true" />
          <span>{CAMPUS_TITLE}</span>
        </p>
      </div>
      <AppBar />
      <main id="main-content" className={`app-main has-bottom-nav ${className}`.trim()} tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
