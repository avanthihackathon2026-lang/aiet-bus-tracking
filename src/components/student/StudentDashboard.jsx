"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  MapPin,
  MapPinOff,
  Phone,
  Radio,
  Sparkles,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import AppShell from "@/components/ui/AppShell";
import Avatar from "@/components/ui/Avatar";
import LiveMap from "@/components/map/LiveMap";
import { useAuth } from "@/components/providers/AuthProvider";
import { fetchBuses, fetchMyStudentRecord } from "@/lib/dataService";
import { subscribeLiveBuses } from "@/lib/liveBusService";
import {
  buildRouteMetrics,
  computeEta,
  isValidCoord,
  projectPointOnRoute,
} from "@/lib/geo";
import { liveStateOf } from "@/lib/mapUtils";
import { prettyPhone, telHref, timeAgo } from "@/lib/format";
import styles from "./StudentDashboard.module.css";

const EMPTY_TELEMETRY = {};

function stopsFromRecord(shape, stopFractions) {
  return shape.map((stop, index) => ({ stop, index, fraction: stopFractions[index] ?? 0 }));
}

export default function StudentDashboard() {
  const { user } = useAuth();

  const [record, setRecord] = useState(null);
  const [buses, setBuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [telemetryByBus, setTelemetryByBus] = useState(EMPTY_TELEMETRY);
  const [now, setNow] = useState(() => Date.now());

  const [viewMode, setViewMode] = useState("mine"); // mine | all
  const [allSelectedId, setAllSelectedId] = useState(null);
  const [fitRequest, setFitRequest] = useState(null);
  const fitNonceRef = useRef(0);

  // ── Data loading ────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [myRecord, fleet] = await Promise.all([
          fetchMyStudentRecord(user),
          fetchBuses(),
        ]);
        if (!active) return;
        setRecord(myRecord);
        setBuses(Array.isArray(fleet) ? fleet : []);
        setLoadError(null);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setLoadError(err?.message || "Could not load your bus dashboard.");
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
  useEffect(() => subscribeLiveBuses((snapshot) => setTelemetryByBus(snapshot || EMPTY_TELEMETRY)), []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // ── Derived data ────────────────────────────────────────────
  const myBus = useMemo(() => {
    if (!record) return null;
    const found = buses.find((b) => b.id === record.bus_id);
    if (found) return found;
    // Demo seed buses use the same ids; only fall back to a stub if the fleet list is empty.
    return null;
  }, [record, buses]);

  const myStops = useMemo(() => (myBus?.stops ? myBus.stops : []), [myBus]);
  const myStop = useMemo(() => {
    if (!record) return null;
    return (
      myStops.find((s) => s.id === record.stop_id) ||
      record.stop ||
      null
    );
  }, [record, myStops]);

  const metrics = useMemo(
    () => buildRouteMetrics(myBus?.route_polyline || []),
    [myBus]
  );

  const myTelemetry = myBus ? telemetryByBus[myBus.id] || null : null;
  const liveState = liveStateOf(myTelemetry, now);

  const eta = useMemo(
    () =>
      computeEta({
        telemetry: myTelemetry,
        stop: myStop,
        metrics,
        now,
      }),
    [myTelemetry, myStop, metrics, now]
  );

  const stopPositions = useMemo(() => {
    if (!metrics.points.length) return [];
    return myStops.map((s) =>
      isValidCoord(s.lat, s.lng)
        ? projectPointOnRoute(metrics, { lat: s.lat, lng: s.lng }).fraction
        : 0
    );
  }, [myStops, metrics]);

  const busFractionNow = useMemo(() => {
    if (!metrics.points.length) return null;
    if (!myTelemetry || !isValidCoord(myTelemetry.lat, myTelemetry.lng)) return null;
    return projectPointOnRoute(metrics, { lat: myTelemetry.lat, lng: myTelemetry.lng }).fraction;
  }, [metrics, myTelemetry]);

  // ── Map helpers ─────────────────────────────────────────────
  const mineBuses = useMemo(() => (myBus ? [myBus] : []), [myBus]);
  const allBusIds = useMemo(() => buses.map((b) => b.id), [buses]);
  const selectedAllId =
    allSelectedId && buses.some((b) => b.id === allSelectedId) ? allSelectedId : myBus?.id || null;

  const requestFit = useCallback((ids) => {
    fitNonceRef.current += 1;
    setFitRequest({ ids, nonce: fitNonceRef.current });
  }, []);

  const switchView = useCallback(
    (mode) => {
      if (!myBus || mode === viewMode) return;
      if (mode === "all") {
        setViewMode("all");
        setAllSelectedId(myBus.id);
        requestFit(null);
      } else {
        setViewMode("mine");
        requestFit([myBus.id]);
      }
    },
    [myBus, viewMode, requestFit]
  );

  const selectFleetBus = useCallback(
    (busId) => {
      setAllSelectedId(busId);
      requestFit([busId]);
    },
    [requestFit]
  );

  // ── Render states ─────────────────────────────────────────
  if (loading) {
    return (
      <AppShell>
        <div className={styles.page} aria-busy="true">
          <span className="sr-only">Loading your bus dashboard…</span>
          <div className={`skeleton ${styles.skeletonHero}`} />
          <div className={styles.skeletonGrid}>
            <div className={`skeleton ${styles.skeletonMap}`} />
            <div className={`skeleton ${styles.skeletonSide}`} />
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
          <h1>Dashboard didn&apos;t load</h1>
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

  if (!record) {
    return (
      <AppShell>
        <div className={`card ${styles.fatalCard}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/illustrations/no-data.svg" alt="" width="240" height="180" />
          <h1>Your student profile isn&apos;t linked yet</h1>
          <p>
            Your sign-in works, but we couldn&apos;t find a bus or boarding point for this account. Ask
            the transport office to add your roll number to a bus, then refresh this page.
          </p>
          <div className={styles.fatalActions}>
            <button type="button" className="btn btn-primary" onClick={retryLoad}>
              Refresh
            </button>
            <Link href="/fleet" className="btn btn-outline">
              View all buses
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!myBus) {
    return (
      <AppShell>
        <div className={`card ${styles.fatalCard}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/illustrations/route-planning.svg" alt="" width="250" height="180" />
          <h1>Your bus isn&apos;t in the fleet list yet</h1>
          <p>
            We found your student record, but the bus assigned to you isn&apos;t available right now. Try
            refreshing — if it still doesn&apos;t appear, check with the transport office.
          </p>
          <div className={styles.fatalActions}>
            <button type="button" className="btn btn-primary" onClick={retryLoad}>
              Refresh
            </button>
            <Link href="/fleet" className="btn btn-outline">
              View all buses
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  // ── Hero state ────────────────────────────────────────────
  const stopName = myStop?.name || "your stop";
  const busCode = myBus.bus_number;
  const isDemo = myTelemetry?.source === "demo";

  let heroTone = styles.heroNeutral;
  let heroIcon = <MapPin size={22} aria-hidden="true" />;
  let heroTitle = null;
  let heroSub = "";
  if (eta.status === "arriving") {
    heroTone = styles.heroGreen;
    heroIcon = <Radio size={22} aria-hidden="true" />;
    heroTitle = (
      <>
        Bus <span className={styles.busCode}>{busCode}</span> will reach{" "}
        <span className={styles.busCode}>{stopName}</span> in{" "}
        <span className={styles.etaNumber}>
          {eta.etaMinutes} {eta.etaMinutes === 1 ? "minute" : "minutes"}
        </span>
      </>
    );
    heroSub = `About ${eta.remainingKm} km to go. Live from the driver's phone — refreshes every few seconds.`;
  } else if (eta.status === "arrived") {
    heroTone = styles.heroGreen;
    heroIcon = <MapPin size={22} aria-hidden="true" />;
    heroTitle = (
      <>
        Bus <span className={styles.busCode}>{busCode}</span> has arrived at{" "}
        <span className={styles.busCode}>{stopName}</span>
      </>
    );
    heroSub = `It's at your boarding point now — head over and look for ${busCode}.`;
  } else if (eta.status === "passed") {
    heroTone = styles.heroNeutral;
    heroIcon = <TriangleAlert size={22} aria-hidden="true" />;
    heroTitle = (
      <>
        Bus <span className={styles.busCode}>{busCode}</span> has already passed{" "}
        <span className={styles.busCode}>{stopName}</span>
      </>
    );
    heroSub = "It crossed your boarding point on the way to campus. If you're still waiting, call the driver or check with the transport office.";
  } else if (liveState === "stale" || eta.status === "stale") {
    heroTone = styles.heroAmber;
    heroIcon = <WifiOff size={22} aria-hidden="true" />;
    heroTitle = (
      <>
        Signal lost for Bus <span className={styles.busCode}>{busCode}</span>
      </>
    );
    heroSub = `Last update was ${timeAgo(myTelemetry?.updatedAt, now)} — the bus may be in a low-network stretch. Keep this page open; the ETA comes back as soon as the signal does.`;
  } else if (liveState === "ended") {
    heroTone = styles.heroNeutral;
    heroIcon = <MapPinOff size={22} aria-hidden="true" />;
    heroTitle = <>Today&apos;s trip has ended</>;
    heroSub = `Bus ${busCode} has stopped sharing live location. If you're still waiting at ${stopName}, call the driver.`;
  } else {
    heroTone = styles.heroNeutral;
    heroIcon = <MapPinOff size={22} aria-hidden="true" />;
    heroTitle = <>Trip not started yet</>;
    heroSub = `Driver hasn't started the trip for ${busCode} yet. Your boarding point is ${stopName} — the live ETA appears here the moment the trip begins.`;
  }

  const statusBadge =
    liveState === "live" ? (
      <span className="badge badge-green">Live now</span>
    ) : liveState === "stale" ? (
      <span className="badge badge-amber">Signal lost</span>
    ) : liveState === "ended" ? (
      <span className="badge badge-neutral">Not sharing location</span>
    ) : (
      <span className="badge badge-neutral">Trip not started</span>
    );

  const showRail =
    (liveState === "live" || liveState === "stale") &&
    busFractionNow !== null &&
    eta.stopFraction !== null &&
    eta.stopFraction > 0;
  let railPct = 0;
  if (showRail) {
    if (eta.status === "arrived" || eta.status === "passed") railPct = 100;
    else railPct = Math.max(0, Math.min(100, (busFractionNow / eta.stopFraction) * 100));
  }
  const railKnobPct = Math.min(97, Math.max(3, railPct));

  const originName = myStops[0]?.name || "Route start";
  const driver = myBus.driver || null;

  // ── Map props ─────────────────────────────────────────────
  const isAllView = viewMode === "all";
  const mapBuses = isAllView ? buses : mineBuses;
  const mapRouteBusIds = isAllView ? allBusIds : [];
  const mapHighlightId = isAllView ? selectedAllId : myBus.id;
  const mapStopBusIds = isAllView && selectedAllId ? [selectedAllId] : [myBus.id];
  const mapOwnStopId = isAllView
    ? selectedAllId === myBus.id
      ? record.stop_id
      : null
    : record.stop_id;

  const fleetChips = buses.map((b) => ({
    bus: b,
    state: liveStateOf(telemetryByBus[b.id], now),
  }));

  return (
    <AppShell>
      <div className={styles.page}>
        {/* ── ETA hero ─────────────────────────────────────── */}
        <section className={`${styles.hero} ${heroTone}`} aria-label="Live arrival estimate">
          <div className={styles.heroMain}>
            <div className={styles.heroTop}>
              {statusBadge}
              {isDemo ? (
                <span className={styles.demoChip}>
                  <Sparkles size={13} aria-hidden="true" />
                  Demo drive
                </span>
              ) : null}
            </div>

            <h1 className={styles.heroTitle} aria-live="polite">
              {heroTitle}
            </h1>
            <p className={styles.heroSub}>{heroSub}</p>

            {showRail ? (
              <div className={styles.progressWrap}>
                <div className={styles.progressLabels}>
                  <span>{originName}</span>
                  <span>Your stop · {stopName}</span>
                </div>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-label={`Progress of ${busCode} towards ${stopName}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(railPct)}
                >
                  <span className={styles.progressFill} style={{ width: `${railPct}%` }} />
                  <span className={styles.progressBus} style={{ left: `${railKnobPct}%` }} aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/openmoji/1F68C.svg" alt="" width="18" height="18" />
                  </span>
                </div>
                <p className={styles.progressMeta}>
                  {busCode} is {Math.round(railPct)}% of the way to your stop
                  {myTelemetry?.updatedAt ? ` · updated ${timeAgo(myTelemetry.updatedAt, now)}` : ""}
                </p>
              </div>
            ) : null}
          </div>

          <div className={styles.heroDriver}>
            <div className={styles.heroDriverRow}>
              <Avatar name={driver?.full_name} photoUrl={driver?.photo_url} size="md" />
              <div className={styles.heroDriverText}>
                <span className={styles.heroDriverKicker}>Your driver</span>
                <span className={styles.heroDriverName}>{driver?.full_name || "Not assigned yet"}</span>
                {driver?.phone ? (
                  <span className={styles.heroDriverPhone}>{prettyPhone(driver.phone)}</span>
                ) : (
                  <span className={styles.heroDriverPhone}>No phone on file</span>
                )}
              </div>
            </div>
            {driver?.phone ? (
              <a
                className={`btn btn-success ${styles.callDriverBtn}`}
                href={telHref(driver.phone)}
                aria-label={`Call driver ${driver.full_name || ""} at ${prettyPhone(driver.phone)}`}
              >
                <Phone size={17} aria-hidden="true" />
                Call driver
              </a>
            ) : (
              <button type="button" className={`btn btn-outline ${styles.callDriverBtn}`} disabled>
                <Phone size={17} aria-hidden="true" />
                No phone on file
              </button>
            )}
          </div>
        </section>

        {/* ── Map + route timeline ─────────────────────────── */}
        <div className={styles.grid}>
          <section className={`card ${styles.mapCard}`} aria-label="Live bus map">
            <div className={styles.mapHead}>
              <div>
                <h2 className={styles.cardTitle}>{isAllView ? "All AIET buses" : "Your bus on the map"}</h2>
                <p className={styles.cardSub}>
                  {isAllView
                    ? "Tap a bus to see its route, stops and driver. Pick a bus below to highlight its route."
                    : `${busCode} · ${myBus.route_name}`}
                </p>
              </div>
              <div
                className={`segmented ${styles.toggle}`}
                role="group"
                aria-label="Choose which buses to show on the map"
              >
                <button
                  type="button"
                  aria-pressed={!isAllView}
                  onClick={() => switchView("mine")}
                >
                  My bus
                </button>
                <button
                  type="button"
                  aria-pressed={isAllView}
                  onClick={() => switchView("all")}
                >
                  All buses
                </button>
              </div>
            </div>

            {isAllView ? (
              <div className={styles.busStrip} role="group" aria-label="Highlight a bus route">
                {fleetChips.map(({ bus, state }) => {
                  const active = bus.id === selectedAllId;
                  return (
                    <button
                      key={bus.id}
                      type="button"
                      className={`${styles.busChip} ${active ? styles.busChipActive : ""}`}
                      aria-pressed={active}
                      onClick={() => selectFleetBus(bus.id)}
                      title={`${bus.bus_number} · ${bus.route_name}${
                        bus.id === myBus.id ? " (your bus)" : ""
                      }`}
                    >
                      <i
                        className={`${styles.chipDot} ${styles[`chipDot_${state}`] || ""}`}
                        aria-hidden="true"
                      />
                      {bus.bus_number}
                      <span className={styles.busChipRoute}>{bus.route_label || bus.route_name}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            <div className={styles.mapWrap}>
              <LiveMap
                buses={mapBuses}
                telemetry={telemetryByBus}
                now={now}
                routeBusIds={mapRouteBusIds}
                stopBusIds={mapStopBusIds}
                highlightBusId={mapHighlightId}
                selectedBusId={mapHighlightId}
                ownBusId={myBus.id}
                ownStopId={mapOwnStopId}
                fitRequest={fitRequest}
                ariaLabel={
                  isAllView
                    ? "Map of all AIET buses"
                    : `Map showing ${busCode} and your boarding point, ${stopName}`
                }
              />
            </div>
            <p className={styles.mapHint}>
              {isAllView
                ? "Green ring = sharing live location · amber = signal lost · grey = trip not started. Tap any bus for its driver and stop list."
                : "Tap the bus or any boarding pin for driver details and the full stop list. Your stop is marked in blue."}
            </p>
          </section>

          <aside className={styles.side}>
            <section className={`card ${styles.routeCard}`} aria-label="Your route and stops">
              <div className={styles.sideHead}>
                <div>
                  <h2 className={styles.cardTitle}>Route stops</h2>
                  <p className={styles.cardSub}>Fixed route · tap the map to see boarding pins</p>
                </div>
                <span className={`badge ${
                  liveState === "live"
                    ? "badge-green"
                    : liveState === "stale"
                      ? "badge-amber"
                      : "badge-neutral"
                }`}>
                  {liveState === "live"
                    ? "Live now"
                    : liveState === "stale"
                      ? "Signal lost"
                      : liveState === "ended"
                        ? "Trip ended"
                        : "Not started"}
                </span>
              </div>

              <div className={styles.busRow}>
                <span className={styles.busRowIcon} aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/openmoji/1F68C.svg" alt="" width="22" height="22" />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className={styles.busRowTitle}>{busCode}</div>
                  <div className={styles.mutedSmall}>{myBus.route_name}</div>
                </div>
                {driver?.full_name ? (
                  <span className={`badge badge-neutral`} title={`Driver: ${driver.full_name}`}>
                    Driver assigned
                  </span>
                ) : (
                  <span className="badge badge-amber">No driver</span>
                )}
              </div>

              <div className={styles.stopsHead}>
                <span>Stops in order</span>
                <span>
                  {myStops.length} {myStops.length === 1 ? "stop" : "stops"}
                </span>
              </div>

              <ol className={styles.stopsList}>
                {stopsFromRecord(myStops, stopPositions).map(({ stop, index, fraction }) => {
                  const isYou = stop.id === record.stop_id;
                  const passed =
                    busFractionNow !== null &&
                    (isYou && eta.status === "passed"
                      ? true
                      : isYou && eta.status === "arrived"
                        ? false
                        : fraction < busFractionNow - 0.002);
                  return (
                    <li
                      key={stop.id}
                      className={`${styles.stopItem} ${passed ? styles.stopPassed : ""} ${
                        isYou ? styles.stopYou : ""
                      }`}
                      aria-current={isYou ? "location" : undefined}
                    >
                      <span className={styles.stopDot} aria-hidden="true">
                        {passed && !isYou ? "✓" : index + 1}
                      </span>
                      <span className={styles.stopLabel}>
                        {stop.name}
                        {isYou ? <em className={styles.youTag}>Your stop</em> : null}
                      </span>
                    </li>
                  );
                })}
                {myStops.length === 0 ? (
                  <li className={styles.mutedSmall} style={{ padding: "8px 4px" }}>
                    No stops have been added to this route yet.
                  </li>
                ) : null}
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
