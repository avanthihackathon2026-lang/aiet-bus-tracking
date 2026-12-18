"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Map as MapIcon,
  MapPinOff,
  Navigation,
  Phone,
  Satellite,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Users,
  X,
} from "lucide-react";
import AppShell from "@/components/ui/AppShell";
import Avatar from "@/components/ui/Avatar";
import LiveMap from "@/components/map/LiveMap";
import { useAuth } from "@/components/providers/AuthProvider";
import { fetchBusForAccount, fetchStudentsForBus } from "@/lib/dataService";
import { publishLiveBus, subscribeLiveBuses } from "@/lib/liveBusService";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { buildRouteMetrics, isValidCoord, simulateTelemetry } from "@/lib/geo";
import { DEMO_SIM_DURATION_MS, GPS_BROADCAST_INTERVAL_MS } from "@/lib/constants";
import { initials, prettyPhone, telHref, timeAgo } from "@/lib/format";
import styles from "./BusConsole.module.css";

const TRANSPORT_LABEL = {
  local: "Demo channel · syncs live across tabs on this device",
  server: "Secure live channel · Firebase Realtime Database",
  "firebase-direct": "Direct live channel · Firebase Realtime Database",
};

function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function EmptyPanel({ illustration, title, body, children }) {
  return (
    <div className="empty-state">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={illustration} alt="" width="220" height="160" />
      <h3>{title}</h3>
      <p>{body}</p>
      {children}
    </div>
  );
}

export default function BusConsole() {
  const { user } = useAuth();

  const [bus, setBus] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [telemetryByBus, setTelemetryByBus] = useState({});
  const [now, setNow] = useState(() => Date.now());

  // Trip state machine
  const [tripMode, setTripMode] = useState("idle"); // idle | gps | demo
  const [gpsStatus, setGpsStatus] = useState("idle"); // idle | waiting | ok
  const [gpsError, setGpsError] = useState(null);
  const [dismissedGps, setDismissedGps] = useState(false);
  const [publishError, setPublishError] = useState(null);
  const [transport, setTransport] = useState(null);
  const [lastSentAt, setLastSentAt] = useState(null);
  const [demoProgress, setDemoProgress] = useState(0);
  const [demoComplete, setDemoComplete] = useState(false);
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);

  // UI state
  const [mobileTab, setMobileTab] = useState("map"); // map | list
  const [query, setQuery] = useState("");

  const tripRef = useRef({
    mode: "idle",
    timer: null,
    watchId: null,
    lastCoords: null,
    lastFrame: null,
    gpsOk: false,
    simStart: 0,
    demoT: 0,
    metrics: null,
  });
  const accessTokenRef = useRef(undefined);

  // ── Data loading ────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const myBus = await fetchBusForAccount(user);
        if (!active) return;
        if (!myBus) {
          setBus(null);
          setStudents([]);
          setLoadError(null);
          setLoading(false);
          return;
        }
        const list = await fetchStudentsForBus(myBus.id);
        if (!active) return;
        setBus(myBus);
        setStudents(list);
        setLoadError(null);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setLoadError(err?.message || "Could not load your trip console.");
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, reloadKey]);

  const retryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadKey((k) => k + 1);
  };

  // ── Live telemetry subscription + 1s clock ─────────────────
  useEffect(() => subscribeLiveBuses((snapshot) => setTelemetryByBus(snapshot)), []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // ── Helpers ────────────────────────────────────────────────
  const stopResources = useCallback(() => {
    const cur = tripRef.current;
    if (cur.timer) {
      clearInterval(cur.timer);
      cur.timer = null;
    }
    if (cur.watchId !== null && cur.watchId !== undefined) {
      try {
        navigator.geolocation?.clearWatch(cur.watchId);
      } catch {
        /* ignore */
      }
      cur.watchId = null;
    }
  }, []);

  const refreshAccessToken = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      accessTokenRef.current = undefined;
      return;
    }
    try {
      const { data } = await supabase.auth.getSession();
      accessTokenRef.current = data?.session?.access_token || undefined;
    } catch {
      accessTokenRef.current = undefined;
    }
  }, []);

  const publishFrame = useCallback(async (frame) => {
    try {
      const res = await publishLiveBus({
        busId: frame.busId,
        payload: frame,
        accessToken: accessTokenRef.current,
      });
      tripRef.current.lastFrame = frame;
      setTransport(res.transport);
      setPublishError(null);
      setLastSentAt(frame.updatedAt);
      return true;
    } catch (err) {
      setPublishError(err?.message || "Couldn't send your live location. We'll retry every 3 seconds.");
      return false;
    }
  }, []);

  // Stop everything when leaving the page (never keep GPS watchers alive)
  useEffect(
    () => () => {
      stopResources();
      tripRef.current.mode = "idle";
    },
    [stopResources]
  );

  const buildGpsFrame = (coords, isLive = true) => ({
    busId: bus.id,
    busNumber: bus.bus_number,
    isLive,
    lat: coords.lat,
    lng: coords.lng,
    speed: coords.speed,
    heading: coords.heading,
    updatedAt: Date.now(),
    source: "gps",
  });

  function failGps(message) {
    const cur = tripRef.current;
    const last = cur.lastFrame;
    stopResources();
    cur.mode = "idle";
    cur.gpsOk = false;
    if (last && isValidCoord(last.lat, last.lng)) {
      // Never leave a ghost "live" marker behind if GPS drops mid-trip
      publishFrame({ ...last, isLive: false, speed: 0, heading: 0, updatedAt: Date.now() });
    }
    setTripMode("idle");
    setGpsStatus("idle");
    setLastSentAt(null);
    setGpsError(message);
    setDismissedGps(false);
  }

  function onGpsPosition(pos) {
    const cur = tripRef.current;
    if (cur.mode !== "gps") return;
    const c = pos?.coords;
    if (!c || !isValidCoord(c.latitude, c.longitude)) return;
    const coords = {
      lat: Number(c.latitude.toFixed(6)),
      lng: Number(c.longitude.toFixed(6)),
      speed: Number.isFinite(c.speed) && c.speed > 0 ? Number(c.speed.toFixed(2)) : 0,
      heading: Number.isFinite(c.heading) ? Math.round(c.heading) : 0,
    };
    cur.lastCoords = coords;
    if (!cur.gpsOk) {
      cur.gpsOk = true;
      setGpsStatus("ok");
      publishFrame(buildGpsFrame(coords, true));
    }
  }

  function onGpsError(err) {
    if (tripRef.current.mode !== "gps") return;
    const code = err?.code;
    if (code === 1) {
      failGps(
        "Location permission was denied. Open this site's permissions (the lock or tune icon beside the address bar), allow Location, then press Start Trip again. On phones, also turn on Location for your browser in system settings."
      );
    } else if (code === 2) {
      failGps(
        "Your device couldn't get a GPS fix. Move to an open area and try Start Trip again — or use Demo drive to run the full route without GPS."
      );
    } else {
      failGps(
        "GPS took too long to respond. Check that location services are turned on and try again — or use Demo drive to run the full route without GPS."
      );
    }
  }

  const startTrip = async (kind) => {
    if (!bus || tripRef.current.mode !== "idle" || starting || ending) return;
    setPublishError(null);
    setGpsError(null);
    setDismissedGps(false);
    setStarting(true);
    await refreshAccessToken();

    if (kind === "demo") {
      const metrics = buildRouteMetrics(bus.route_polyline);
      if (!metrics.points.length) {
        setPublishError("This bus's route has no path data yet, so Demo drive can't run. Ask the transport office to check the route.");
        setStarting(false);
        return;
      }
      const cur = tripRef.current;
      cur.mode = "demo";
      cur.metrics = metrics;
      cur.simStart = Date.now();
      cur.demoT = 0;
      cur.lastCoords = null;
      cur.lastFrame = null;
      cur.gpsOk = false;
      setTripMode("demo");
      setGpsStatus("idle");
      setDemoProgress(0);
      setDemoComplete(false);
      setTransport(null);
      setLastSentAt(null);
      setStarting(false);

      const first = simulateTelemetry({
        metrics,
        bus,
        t: 0,
        now: Date.now(),
        durationMs: DEMO_SIM_DURATION_MS,
      });
      if (first) publishFrame(first);

      cur.timer = setInterval(() => {
        const runtime = tripRef.current;
        if (runtime.mode !== "demo") return;
        const t = Math.min(1, (Date.now() - runtime.simStart) / DEMO_SIM_DURATION_MS);
        runtime.demoT = t;
        setDemoProgress(t);
        if (t >= 1) setDemoComplete(true);
        const frame = simulateTelemetry({
          metrics: runtime.metrics,
          bus,
          t,
          now: Date.now(),
          durationMs: DEMO_SIM_DURATION_MS,
        });
        if (frame) publishFrame(frame);
      }, GPS_BROADCAST_INTERVAL_MS);
      return;
    }

    // Real GPS mode
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError(
        "This browser doesn't support location access. Use Demo drive to run the trip without GPS, or open the app in Chrome, Edge, Firefox or Safari."
      );
      setStarting(false);
      return;
    }
    const cur = tripRef.current;
    cur.mode = "gps";
    cur.lastCoords = null;
    cur.lastFrame = null;
    cur.gpsOk = false;
    setTripMode("gps");
    setGpsStatus("waiting");
    setTransport(null);
    setLastSentAt(null);
    setStarting(false);
    try {
      cur.watchId = navigator.geolocation.watchPosition(onGpsPosition, onGpsError, {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 18000,
      });
    } catch {
      failGps(
        "Location access couldn't start in this browser. Check your browser's location settings and try again — or use Demo drive."
      );
      return;
    }
    cur.timer = setInterval(() => {
      const runtime = tripRef.current;
      if (runtime.mode !== "gps" || !runtime.lastCoords) return;
      const last = runtime.lastFrame;
      if (last && last.source === "gps" && Date.now() - last.updatedAt < 2000) return;
      publishFrame(buildGpsFrame(runtime.lastCoords, true));
    }, GPS_BROADCAST_INTERVAL_MS);
  };

  const endTrip = async () => {
    const cur = tripRef.current;
    if (cur.mode === "idle" || ending) return;
    const wasMode = cur.mode;
    setEnding(true);
    stopResources();
    cur.mode = "idle";
    cur.gpsOk = false;
    const last = cur.lastFrame;
    setTripMode("idle");
    setGpsStatus("idle");
    setDemoProgress(0);
    setDemoComplete(false);
    setLastSentAt(null);
    if (last && isValidCoord(last.lat, last.lng)) {
      await publishFrame({
        ...last,
        isLive: false,
        speed: 0,
        heading: 0,
        updatedAt: Date.now(),
        source: wasMode === "demo" ? "demo" : "gps",
      });
    }
    setEnding(false);
  };

  // ── Derived data ───────────────────────────────────────────
  const studentsByStop = useMemo(() => {
    const map = {};
    for (const s of students) {
      if (!map[s.stop_id]) map[s.stop_id] = [];
      map[s.stop_id].push(s);
    }
    return map;
  }, [students]);

  const stopGroups = useMemo(() => {
    if (!bus) return [];
    const order = bus.stops || [];
    const groups = order
      .map((stop) => ({ stop, students: studentsByStop[stop.id] || [] }))
      .filter((g) => g.students.length > 0);
    const known = new Set(order.map((s) => s.id));
    const orphans = students.filter((s) => !known.has(s.stop_id));
    if (orphans.length) {
      groups.push({
        stop: { id: "__other", name: "Other boarding points", sequence_order: "?" },
        students: orphans,
      });
    }
    return groups;
  }, [bus, students, studentsByStop]);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return stopGroups;
    return stopGroups
      .map((group) => ({
        stop: group.stop,
        students: group.students.filter((s) =>
          [s.full_name, s.roll_number, s.phone, s.stop_name, group.stop.name]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(normalizedQuery))
        ),
      }))
      .filter((g) => g.students.length > 0);
  }, [stopGroups, normalizedQuery]);
  const filteredCount = filteredGroups.reduce((sum, g) => sum + g.students.length, 0);

  const mapBuses = useMemo(() => (bus ? [bus] : []), [bus]);
  const isLiveTrip = tripMode !== "idle";

  // ── Render states ─────────────────────────────────────────
  if (loading) {
    return (
      <AppShell>
        <div className={styles.page} aria-busy="true">
          <span className="sr-only">Loading your trip console…</span>
          <div className={`skeleton ${styles.skeletonBar}`} />
          <div className={styles.skeletonGrid}>
            <div className={`skeleton ${styles.skeletonMap}`} />
            <div className={`skeleton ${styles.skeletonList}`} />
          </div>
        </div>
      </AppShell>
    );
  }

  if (loadError) {
    return (
      <AppShell>
        <div className={`card ${styles.fatalCard}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/illustrations/no-signal.svg" alt="" width="240" height="180" />
          <h1>Trip console didn&apos;t load</h1>
          <p>{loadError}</p>
          <div className={styles.fatalActions}>
            <button type="button" className="btn btn-primary" onClick={retryLoad}>
              Try again
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!bus) {
    return (
      <AppShell>
        <div className={`card ${styles.fatalCard}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/illustrations/route-planning.svg" alt="" width="260" height="190" />
          <h1>No bus is linked to this account yet</h1>
          <p>
            Your sign-in works, but it isn&apos;t connected to a bus. Ask the transport office to link your
            bus account, then refresh this page.
          </p>
          <div className={styles.fatalActions}>
            <button type="button" className="btn btn-primary" onClick={retryLoad}>
              Refresh
            </button>
            <Link href="/login" className="btn btn-outline">
              Back to sign in
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  // ── Status pill ───────────────────────────────────────────
  let pill;
  if (tripMode === "idle") {
    pill = (
      <span className={styles.tripPillIdle}>
        <span className={styles.pillDot} aria-hidden="true" />
        Not Started
      </span>
    );
  } else if (tripMode === "gps" && gpsStatus === "waiting") {
    pill = (
      <span className={styles.tripPillWait}>
        <span className={`${styles.pillDot} ${styles.pillDotPulse}`} aria-hidden="true" />
        Starting · Waiting for GPS fix
      </span>
    );
  } else {
    pill = (
      <span className={styles.tripPillLive}>
        <span className={`${styles.pillDot} ${styles.pillDotPulse}`} aria-hidden="true" />
        {tripMode === "demo" && demoComplete ? "Live • At campus" : "Live • Sharing every 3s"}
      </span>
    );
  }

  const remainingMs = Math.max(0, DEMO_SIM_DURATION_MS * (1 - demoProgress));
  const transportText = transport ? TRANSPORT_LABEL[transport] || "Live channel" : "Connecting…";

  return (
    <AppShell>
      <div className={styles.page}>
        {/* ── Top control bar ─────────────────────────────── */}
        <section className={`card ${styles.controlBar}`} aria-label="Trip controls">
          <div className={styles.busIdentity}>
            <span className={styles.busBadge} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/openmoji/1F68C.svg" alt="" width="32" height="32" />
            </span>
            <div className={styles.busIdentityText}>
              <div className={styles.busNumberRow}>
                <h1 className={styles.busNumber}>{bus.bus_number}</h1>
                <span className="badge badge-blue">Fixed route</span>
                {tripMode === "demo" ? <span className="badge badge-neutral">Demo drive</span> : null}
              </div>
              <p className={styles.routeName}>{bus.route_name}</p>
            </div>
          </div>

          <div className={styles.driverBlock}>
            <Avatar name={bus.driver?.full_name} photoUrl={bus.driver?.photo_url} size="md" />
            <div className={styles.driverText}>
              <span className={styles.driverEyebrow}>Fixed driver</span>
              <span className={styles.driverName}>{bus.driver?.full_name || "No driver assigned"}</span>
              {bus.driver?.phone ? (
                <a className={styles.driverPhone} href={telHref(bus.driver.phone)}>
                  {prettyPhone(bus.driver.phone)}
                </a>
              ) : (
                <Link href="/drivers" className={styles.driverLink}>
                  Assign a driver →
                </Link>
              )}
            </div>
          </div>

          <div className={styles.controlActions}>
            <div className={styles.pillRow} role="status" aria-live="polite">
              {pill}
            </div>
            <div className={styles.actionRow}>
              {tripMode === "idle" ? (
                <>
                  <button
                    type="button"
                    className="btn btn-success btn-lg"
                    onClick={() => startTrip("gps")}
                    disabled={starting || ending}
                  >
                    <Navigation size={18} strokeWidth={2.2} aria-hidden="true" />
                    Start Trip
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-lg"
                    onClick={() => startTrip("demo")}
                    disabled={starting || ending}
                    title="Runs the full route to campus in 4 minutes — great for demos and testing without GPS"
                  >
                    <Sparkles size={18} strokeWidth={2.1} aria-hidden="true" />
                    Demo drive
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-danger btn-lg"
                  onClick={endTrip}
                  disabled={ending}
                >
                  {ending ? (
                    <span className="spinner" style={{ width: 16, height: 16 }} aria-hidden="true" />
                  ) : (
                    <Square size={15} strokeWidth={0} fill="currentColor" aria-hidden="true" />
                  )}
                  {ending ? "Ending trip…" : "End Trip"}
                </button>
              )}
            </div>
          </div>

          {tripMode === "demo" ? (
            <div className={styles.demoStrip}>
              <div className={styles.demoHead}>
                <span>
                  {demoComplete
                    ? "Demo drive complete · Arrived at AIET Campus"
                    : `Demo drive · ${bus.bus_number} → AIET Campus`}
                </span>
                <span>
                  {demoComplete ? "100%" : `${Math.round(demoProgress * 100)}% · ${formatCountdown(remainingMs)} left`}
                </span>
              </div>
              <div
                className={styles.demoTrack}
                role="progressbar"
                aria-label="Demo drive progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(demoProgress * 100)}
              >
                <span className={styles.demoFill} style={{ width: `${Math.round(demoProgress * 100)}%` }} />
              </div>
            </div>
          ) : null}

          <div className={styles.controlFoot}>
            <span>
              <ShieldCheck size={15} aria-hidden="true" />
              Location is only shared while a trip is active.
            </span>
            {isLiveTrip ? (
              <>
                <span>
                  <Satellite size={15} aria-hidden="true" />
                  {transportText}
                </span>
                <span>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  {lastSentAt ? `Last sent ${timeAgo(lastSentAt, now)}` : "Waiting for first update…"}
                </span>
              </>
            ) : (
              <span>
                <Info size={15} aria-hidden="true" />
                Start Trip uses this device&apos;s GPS. Demo drive simulates the whole route in 4 minutes.
              </span>
            )}
          </div>
        </section>

        {/* ── Alerts ──────────────────────────────────────── */}
        {gpsError && !dismissedGps ? (
          <div className={styles.alerts}>
            <div className="alert alert-warning" role="alert">
              <MapPinOff size={19} aria-hidden="true" />
              <div className={styles.alertBody}>
                <strong>Location access needed for Start Trip</strong>
                <p>{gpsError}</p>
              </div>
              <button
                type="button"
                className={styles.alertClose}
                onClick={() => setDismissedGps(true)}
                aria-label="Dismiss location alert"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {publishError ? (
          <div className={styles.alerts}>
            <div className="alert alert-error" role="alert">
              <AlertCircle size={19} aria-hidden="true" />
              <div className={styles.alertBody}>
                <strong>Live update couldn&apos;t be sent</strong>
                <p>
                  {publishError}
                  {isLiveTrip ? " We retry automatically every 3 seconds." : ""}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {/* ── Mobile tabs ─────────────────────────────────── */}
        <div
          className={`segmented ${styles.mobileTabs}`}
          role="group"
          aria-label="Switch between map and student list"
        >
          <button
            type="button"
            aria-pressed={mobileTab === "map"}
            onClick={() => setMobileTab("map")}
          >
            <MapIcon size={16} aria-hidden="true" />
            Live map
          </button>
          <button
            type="button"
            aria-pressed={mobileTab === "list"}
            onClick={() => setMobileTab("list")}
          >
            <Users size={16} aria-hidden="true" />
            Students ({students.length})
          </button>
        </div>

        {/* ── Map + student list ──────────────────────────── */}
        <div className={styles.grid}>
          <section
            className={`card ${styles.mapCard} ${mobileTab === "list" ? styles.mobileHidden : ""}`}
            aria-label="Live map"
          >
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.cardTitle}>Live map</h2>
                <p className={styles.cardSub}>
                  Boarding points only — tap a pin to see who boards there and call them.
                </p>
              </div>
              <div className={styles.legend} aria-hidden="true">
                <span>
                  <i className={styles.legendDot} />
                  Your bus
                </span>
                <span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/openmoji/1F68F.svg" alt="" width="15" height="15" />
                  Boarding point
                </span>
              </div>
            </div>
            <div className={styles.mapWrap}>
              <LiveMap
                buses={mapBuses}
                telemetry={telemetryByBus}
                now={now}
                routeBusIds={[]}
                highlightBusId={bus.id}
                stopBusIds={[bus.id]}
                selectedBusId={bus.id}
                studentsByStop={studentsByStop}
                ariaLabel={`Live map for ${bus.bus_number}, ${bus.route_name}`}
              />
            </div>
          </section>

          <section
            className={`card ${styles.listCard} ${mobileTab === "map" ? styles.mobileHidden : ""}`}
            aria-label="Final student list"
          >
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.cardTitle}>Final Student List</h2>
                <p className={styles.cardSub}>
                  {students.length} {students.length === 1 ? "student" : "students"} across {stopGroups.length}{" "}
                  boarding {stopGroups.length === 1 ? "point" : "points"}
                </p>
              </div>
            </div>

            <div className={styles.listTools}>
              <div className="input-wrap has-icon has-trailing">
                <Search size={17} className="input-icon" aria-hidden="true" />
                <input
                  type="search"
                  className="input"
                  placeholder="Search student, roll no or stop"
                  aria-label="Search students"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query ? (
                  <button
                    type="button"
                    className="input-trailing"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className={styles.listScroll}>
              {students.length === 0 ? (
                <div className={styles.emptyWrap}>
                  <EmptyPanel
                    illustration="/illustrations/no-data.svg"
                    title="No students assigned yet"
                    body={`Students added to ${bus.bus_number} by the transport office will appear here, grouped by boarding point.`}
                  />
                </div>
              ) : filteredGroups.length === 0 ? (
                <div className={styles.emptyWrap}>
                  <EmptyPanel
                    illustration="/illustrations/search.svg"
                    title="No students match your search"
                    body={`Nothing found for “${query.trim()}”. Try a name, roll number or boarding point.`}
                  >
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setQuery("")}>
                      Clear search
                    </button>
                  </EmptyPanel>
                </div>
              ) : (
                <>
                  <span className="sr-only" aria-live="polite">
                    {normalizedQuery ? `${filteredCount} students match your search` : ""}
                  </span>
                  {filteredGroups.map((group) => (
                    <div key={group.stop.id} className={styles.stopGroup}>
                      <div className={styles.stopHead}>
                        <span className={styles.stopSeq} aria-hidden="true">
                          {group.stop.sequence_order}
                        </span>
                        <span className={styles.stopName}>{group.stop.name}</span>
                        <span className={styles.stopCount}>
                          {group.students.length} {group.students.length === 1 ? "student" : "students"}
                        </span>
                      </div>
                      <ul className={styles.studentRows}>
                        {group.students.map((st) => (
                          <li key={st.id} className={styles.studentRow}>
                            <span className={styles.studentAvatar} aria-hidden="true">
                              {initials(st.full_name)}
                            </span>
                            <span className={styles.studentInfo}>
                              <span className={styles.studentName}>{st.full_name}</span>
                              <span className={styles.studentMeta}>
                                <span className="mono">{st.roll_number || "—"}</span>
                                {st.phone ? ` · ${prettyPhone(st.phone)}` : " · No phone number"}
                              </span>
                            </span>
                            {st.phone ? (
                              <a
                                className={`btn btn-sm ${styles.callBtn}`}
                                href={telHref(st.phone)}
                                aria-label={`Call ${st.full_name}`}
                              >
                                <Phone size={15} aria-hidden="true" />
                                Call
                              </a>
                            ) : (
                              <span className={styles.noPhone}>No phone</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </>
              )}
            </div>
          </section>
        </div>

        <p className={styles.trustNote}>
          <ShieldCheck size={15} aria-hidden="true" />
          GPS is only captured after you press Start Trip, and stops immediately when you press End Trip or close
          this page. Students never see individual student pins — only boarding points and their bus.
        </p>
      </div>
    </AppShell>
  );
}
