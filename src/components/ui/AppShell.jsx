"use client";

import AppBar from "@/components/ui/AppBar";

/** Interior page frame: navy top bar, mobile bottom nav, padded main region. */
export default function AppShell({ children, className = "" }) {
  return (
    <>
      <AppBar />
      <main id="main-content" className={`app-main has-bottom-nav ${className}`.trim()} tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
