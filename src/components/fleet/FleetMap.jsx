"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BusFront,
  CircleDashed,
  LocateFixed,
  Phone,
  Radio,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import AppShell from "@/components/ui/AppShell";
import Avatar from "@/components/ui/Avatar";
import LiveMap from "@/components/map/LiveMap";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  fetchBuses,
  fetchBusForAccount,
  fetchMyStudentRecord,
} from "@/lib/dataService";
import { subscribeLiveBuses } from "@/lib/liveBusService";
import {
  buildRouteMetrics,
  isValidCoord,
  projectPointOnRoute,
} from "@/lib/geo";
import { liveStateOf } from "@/lib/mapUtils";
import { prettyPhone, telHref, timeAgo } from "@/lib/format";
import styles from "./FleetMap.module.css";

const EMPTY_TELEMETRY = {};
const STATE_ORDER = { live: 0, stale: 1, ended: 2, idle: 3 };

function shortStateLabel(state) {
  switch (state) {
    case "live":
      return "Live now";
    case "stale":
      return "Signal lost";
    case "ended":
      return "Trip ended";
    default:
      return "Not started";
  }
}

function statusNoteText(state, tel, now) {
  switch (state) {
    case "live":
      return `Sharing live location · updated ${timeAgo(tel?.updatedAt, now)}${
        tel?.source === "demo" ? " · Demo drive" : ""
      }`;
    case "stale":
      return `Signal lost · last seen ${timeAgo(tel?.updatedAt, now)}. The phone may be in a low-network stretch.`;
    case "ended":
      return `Today's trip has ended · last seen ${timeAgo(tel?.updatedAt, now)}.`;
    default:
      return "Trip hasn't started yet — the marker sits at the start of its fixed route.";
  }
}

function StateBadge({ state }) {
  const cls =
    state === "live"
      ? "badge badge-green"
      : state === "stale"
        ? "badge badge-amber"
        : "badge badge-neutral";
  return <span className={cls}>{shortStateLabel(state)}</span>;
}

export default function FleetMap() {
  const { user, profile } = useAuth();
  const role = profile?.role || "student";

  const [buses, setBuses] = useState([]);
  const [ownBusId, setOwnBusId] = useState(null);
  const [ownStopId, setOwnStopId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [telemetryByBus, setTelemetryByBus] = useState(EMPTY_TELEMETRY);
  const [now, setNow] = useState(() => Date.now());

  const [selectedIdState, setSelectedIdState] = useState(null);
  const [pinsMode, setPinsMode] = useState("selected"); // selected | all
  const [fitRequest, setFitRequest] = useState(null);

  const fitNonceRef = useRef(0);
  const telemetryRef = useRef(EMPTY_TELEMETRY);
  const listScrollRef = useRef(null);

  // ── Live telemetry subscription (declared before the loader so the loader can read it) ──
  useEffect(
    () =>
      subscribeLiveBuses((snapshot) => {
        const next = snapshot || EMPTY_TELEMETRY;
        telemetryRef.current = next;
        setTelemetryByBus(next);
      }),
    []
  );

  // ── 1s clock for relative times + stale detection ────────────
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // ── Data loading ────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const fleet = await fetchBuses();
        let mineId = null;
        let myStopId = null;
        if (user && role === "student") {
          const rec = await fetchMyStudentRecord(user);
          if (rec) {
            mineId = rec.bus_id || null;
            myStopId = rec.stop_id || null;
          }
        } else if (user && role === "bus") {
          const mine = await fetchBusForAccount(user);
          if (mine) mineId = mine.id || null;
        }
        if (!active) return;
        const list = Array.isArray(fleet) ? fleet : [];
        const currentTel = telemetryRef.current || EMPTY_TELEMETRY;
        // Default selection: your own bus → first bus sharing live location → first bus.
        const firstLive = list.find(
          (b) => liveStateOf(currentTel[b.id] || null, Date.now()) === "live"
        );
        const initial =
          (mineId && list.some((b) => b.id === mineId) ? mineId : null) ||
          firstLive?.id ||
          list[0]?.id ||
          null;
        setBuses(list);
        setOwnBusId(mineId);
        setOwnStopId(myStopId);
        setSelectedIdState(initial);
        setLoadError(null);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setLoadError(err?.message || "Could not load the fleet right now.");
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, role, reloadKey]);

  const retryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadKey((k) => k + 1);
  };

  // ── Derived data ────────────────────────────────────────────
  const selectedId =
    selectedIdState && buses.some((b) => b.id === selectedIdState)
      ? selectedIdState
      : buses[0]?.id || null;

  const selectedBus = useMemo(
    () => buses.find((b) => b.id === selectedId) || null,
    [buses, selectedId]
  );
  const selectedTel = selectedBus ? telemetryByBus[selectedBus.id] || null : null;
  const selectedState = liveStateOf(selectedTel, now);

  const selectedMetrics = useMemo(
    () => buildRouteMetrics(selectedBus?.route_polyline || []),
    [selectedBus]
  );
  const remainingKm = useMemo(() => {
    if (!selectedMetrics.totalKm) return null;
    if (!selectedTel || !isValidCoord(selectedTel.lat, selectedTel.lng)) return null;
    const { fraction } = projectPointOnRoute(selectedMetrics, {
      lat: selectedTel.lat,
      lng: selectedTel.lng,
    });
    return Math.max(0, selectedMetrics.totalKm * (1 - fraction));
  }, [selectedMetrics, selectedTel]);

  const counts = useMemo(() => {
    const out = { live: 0, stale: 0, ended: 0, idle: 0, total: buses.length };
    for (const bus of buses) {
      const state = liveStateOf(telemetryByBus[bus.id] || null, now);
      out[state] += 1;
    }
    return out;
  }, [buses, telemetryByBus, now]);

  const sortedBuses = useMemo(() => {
    return buses
      .map((bus) => ({ bus, state: liveStateOf(telemetryByBus[bus.id] || null, now) }))
      .sort((a, b) => {
        const aOwn = a.bus.id === ownBusId ? 0 : 1;
        const bOwn = b.bus.id === ownBusId ? 0 : 1;
        return (
          aOwn - bOwn ||
          STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
          a.bus.bus_number.localeCompare(b.bus.bus_number)
        );
      });
  }, [buses, telemetryByBus, now, ownBusId]);

  const stopCount = useMemo(
    () => buses.reduce((sum, b) => sum + (Array.isArray(b.stops) ? b.stops.length : 0), 0),
    [buses]
  );

  const latestTelemetryAt = useMemo(() => {
    let latest = 0;
    for (const bus of buses) {
      const tel = telemetryByBus[bus.id];
      if (tel?.updatedAt && tel.updatedAt > latest) latest = tel.updatedAt;
    }
    return latest;
  }, [buses, telemetryByBus]);

  // ── Map helpers ─────────────────────────────────────────────
  const allBusIds = useMemo(() => buses.map((b) => b.id), [buses]);
  const pinsAll = pinsMode === "all";
  const mapStopBusIds = useMemo(() => {
    if (pinsAll) return allBusIds;
    return selectedId ? [selectedId] : [];
  }, [pinsAll, allBusIds, selectedId]);
  const mapOwnStopId = pinsAll
    ? ownStopId
    : selectedId && selectedId === ownBusId
      ? ownStopId
      : null;

  const requestFit = useCallback((ids) => {
    fitNonceRef.current += 1;
    setFitRequest({ ids, nonce: fitNonceRef.current });
  }, []);

  const selectBus = useCallback(
    (busId) => {
      setSelectedIdState(busId);
      requestFit([busId]);
    },
    [requestFit]
  );

  // Clicking a marker on the map selects the bus (highlights its route, fills the detail
  // panel) without moving the camera — the popup that just opened stays put.
  const handleMapSelectBus = useCallback((bus) => {
    if (bus?.id) setSelectedIdState(bus.id);
  }, []);

  const fitSelected = useCallback(() => {
    if (!selectedId) return;
    requestFit([selectedId]);
  }, [requestFit, selectedId]);

  // Keep the selected bus visible in the list — e.g. when it was picked from a map marker.
  // Scrolls only the list box itself, never the page.
  useEffect(() => {
    const box = listScrollRef.current;
    if (!box) return;
    const active = box.querySelector('[aria-pressed="true"]');
    if (!active) return;
    const boxRect = box.getBoundingClientRect();
    const rowRect = active.getBoundingClientRect();
    if (rowRect.top < boxRect.top) box.scrollTop -= boxRect.top - rowRect.top + 6;
    else if (rowRect.bottom > boxRect.bottom) box.scrollTop += rowRect.bottom - boxRect.bottom + 6;
  }, [selectedId]);

  // ── Render states ─────────────────────────────────────────
  if (loading) {
    return (
      <AppShell>
        <div className={styles.page} aria-busy="true">
          <span className="sr-only">Loading the fleet map…</span>
          <div className={styles.skeletonKpis}>
            <div className={`skeleton ${styles.skeletonKpi}`} />
            <div className={`skeleton ${styles.skeletonKpi}`} />
            <div className={`skeleton ${styles.skeletonKpi}`} />
            <div className={`skeleton ${styles.skeletonKpi}`} />
          </div>
          <div className={styles.grid}>
            <div className={`skeleton ${styles.skeletonMap}`} />
            <div className={styles.skeletonSide}>
              <div className={`skeleton ${styles.skeletonList}`} />
              <div className={`skeleton ${styles.skeletonDetail}`} />
            </div>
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
          <h1>Fleet map didn&apos;t load</h1>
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

  if (!buses.length) {
    return (
      <AppShell>
        <div className={`card ${styles.fatalCard}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/illustrations/no-data.svg" alt="" width="240" height="180" />
          <h1>No buses in the fleet yet</h1>
          <p>
            Buses added by the transport office will appear here with their live position, fixed route
            and boarding points.
          </p>
          <div className={styles.fatalActions}>
            <button type="button" className="btn btn-primary" onClick={retryLoad}>
              Refresh
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const driver = selectedBus?.driver || null;
  const stops = Array.isArray(selectedBus?.stops) ? selectedBus.stops : [];
  const notStartedSub = counts.ended
    ? `${counts.idle} waiting · ${counts.ended} ended today`
    : counts.idle
      ? "Waiting for drivers to start"
      : "Every bus is on the road";

  return (
    <AppShell>
      <div className={styles.page}>
        {/* ── Page heading ─────────────────────────────────── */}
        <header className={styles.pageHead}>
          <div>
            <h1 className={styles.pageTitle}>Fleet Map</h1>
            <p className={styles.pageSub}>
              Every AIET bus on one live map — positions, fixed routes and boarding points across
              Visakhapatnam.
            </p>
          </div>
          <div className={styles.headActions}>
            {counts.live > 0 ? (
              <span className="badge badge-green">{counts.live} live now</span>
            ) : (
              <span className="badge badge-neutral">No buses live right now</span>
            )}
            <button type="button" className="btn btn-outline btn-sm" onClick={retryLoad}>
              <RefreshCw size={15} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </header>

        {/* ── KPI strip ────────────────────────────────────── */}
        <section className={styles.kpiRow} aria-label="Fleet summary">
          <div className={`${styles.kpi} ${styles.kpiLive}`}>
            <span className={styles.kpiIcon} aria-hidden="true">
              <Radio size={20} />
            </span>
            <div className={styles.kpiText}>
              <div className={styles.kpiValue}>{counts.live}</div>
              <div className={styles.kpiLabel}>Live now</div>
              <div className={styles.kpiSub}>Sharing location every few seconds</div>
            </div>
          </div>
          <div className={`${styles.kpi} ${styles.kpiStale}`}>
            <span className={styles.kpiIcon} aria-hidden="true">
              <WifiOff size={20} />
            </span>
            <div className={styles.kpiText}>
              <div className={styles.kpiValue}>{counts.stale}</div>
              <div className={styles.kpiLabel}>Signal lost</div>
              <div className={styles.kpiSub}>No update for over 30 seconds</div>
            </div>
          </div>
          <div className={styles.kpi}>
            <span className={styles.kpiIcon} aria-hidden="true">
              <CircleDashed size={20} />
            </span>
            <div className={styles.kpiText}>
              <div className={styles.kpiValue}>{counts.idle}</div>
              <div className={styles.kpiLabel}>Not started</div>
              <div className={styles.kpiSub}>{notStartedSub}</div>
            </div>
          </div>
          <div className={`${styles.kpi} ${styles.kpiTotal}`}>
            <span className={styles.kpiIcon} aria-hidden="true">
              <BusFront size={20} />
            </span>
            <div className={styles.kpiText}>
              <div className={styles.kpiValue}>{counts.total}</div>
              <div className={styles.kpiLabel}>Total buses</div>
              <div className={styles.kpiSub}>
                {counts.total} {counts.total === 1 ? "route" : "routes"} · {stopCount}{" "}
                {stopCount === 1 ? "stop" : "stops"}
              </div>
            </div>
          </div>
        </section>

        {/* ── Map + side panel ─────────────────────────────── */}
        <div className={styles.grid}>
          <section className={`card ${styles.mapCard}`} aria-label="Fleet live map">
            <div className={styles.mapHead}>
              <div>
                <h2 className={styles.mapTitle}>All buses live map</h2>
                <p className={styles.mapSub}>
                  {selectedBus
                    ? `${selectedBus.bus_number} is highlighted — tap any marker for driver details, or a pin for its boarding point.`
                    : "Tap any marker for driver details, or a pin for its boarding point."}
                </p>
              </div>
              <div className={styles.mapTools}>
                <div
                  className={`segmented ${styles.pinToggle}`}
                  role="group"
                  aria-label="Which boarding-point pins to show"
                >
                  <button
                    type="button"
                    aria-pressed={!pinsAll}
                    onClick={() => setPinsMode("selected")}
                  >
                    Selected bus
                  </button>
                  <button
                    type="button"
                    aria-pressed={pinsAll}
                    onClick={() => setPinsMode("all")}
                  >
                    All buses
                  </button>
                </div>
                <button
                  type="button"
                  className={`btn btn-outline ${styles.fitBtn}`}
                  onClick={fitSelected}
                  disabled={!selectedBus}
                  title={
                    selectedBus
                      ? `Fit the map to ${selectedBus.bus_number}'s route`
                      : "Select a bus first"
                  }
                >
                  <LocateFixed size={15} aria-hidden="true" />
                  Fit selected
                </button>
              </div>
            </div>

            <div className={styles.mapWrap}>
              <LiveMap
                buses={buses}
                telemetry={telemetryByBus}
                now={now}
                routeBusIds={allBusIds}
                stopBusIds={mapStopBusIds}
                highlightBusId={selectedId}
                selectedBusId={selectedId}
                ownBusId={ownBusId}
                ownStopId={mapOwnStopId}
                fitRequest={fitRequest}
                onSelectBus={handleMapSelectBus}
                ariaLabel={
                  selectedBus
                    ? `Map of all AIET buses with ${selectedBus.bus_number} highlighted`
                    : "Map of all AIET buses"
                }
              />
            </div>

            <div className={styles.mapFoot}>
              <span>
                <i className={`${styles.legDot} ${styles.legLive}`} aria-hidden="true" />
                Live now
              </span>
              <span>
                <i className={`${styles.legDot} ${styles.legStale}`} aria-hidden="true" />
                Signal lost
              </span>
              <span>
                <i className={styles.legDot} aria-hidden="true" />
                Not started / ended
              </span>
              <span>
                <i className={styles.legRoute} aria-hidden="true" />
                Highlighted route
              </span>
              {latestTelemetryAt ? (
                <span style={{ marginLeft: "auto" }}>
                  Last live update {timeAgo(latestTelemetryAt, now)}
                </span>
              ) : (
                <span style={{ marginLeft: "auto" }}>No live updates yet today</span>
              )}
            </div>
          </section>

          <aside className={styles.side}>
            {/* ── Bus list ─────────────────────────────────── */}
            <section className={`card ${styles.listCard}`} aria-label="Buses in the fleet">
              <div className={styles.sideHead}>
                <h2 className={styles.sideTitle}>Buses</h2>
                <span className={styles.countPill}>
                  {counts.live} live · {counts.total} total
                </span>
              </div>
              <div className={styles.listScroll} ref={listScrollRef}>
                {sortedBuses.map(({ bus, state }) => {
                  const active = bus.id === selectedId;
                  const isOwn = bus.id === ownBusId;
                  return (
                    <button
                      key={bus.id}
                      type="button"
                      className={`${styles.busRow} ${active ? styles.busRowActive : ""}`}
                      aria-pressed={active}
                      onClick={() => selectBus(bus.id)}
                    >
                      <span className={styles.rowIcon} aria-hidden="true">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/openmoji/1F68C.svg" alt="" width="20" height="20" />
                      </span>
                      <span className={styles.rowMain}>
                        <span className={styles.rowTitle}>
                          {bus.bus_number}
                          {isOwn ? <em className={styles.youTag}>YOUR BUS</em> : null}
                        </span>
                        <span className={styles.rowSub}>{bus.route_name}</span>
                      </span>
                      <span className={styles.rowSide}>
                        <span className={styles.rowState}>
                          <i
                            className={`${styles.rowDot} ${styles[`rowDot_${state}`] || ""}`}
                            aria-hidden="true"
                          />
                          {shortStateLabel(state)}
                        </span>
                        <span className={styles.rowDriver}>
                          {bus.driver?.full_name || "No driver assigned"}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* ── Selected bus detail ──────────────────────── */}
            <section className={`card ${styles.detailCard}`} aria-label="Selected bus details">
              <div className={styles.sideHead}>
                <h2 className={styles.sideTitle}>Selected bus</h2>
                <span className={styles.countPill}>Tap a bus or marker to switch</span>
              </div>
              <div className={styles.detailScroll}>
                {selectedBus ? (
                  <>
                    <div className={styles.detailTop}>
                      <span className={styles.busIconLg} aria-hidden="true">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/openmoji/1F68C.svg" alt="" width="28" height="28" />
                      </span>
                      <div className={styles.detailHeading}>
                        <div className={styles.detailTitleRow}>
                          <h3 className={styles.detailTitle}>{selectedBus.bus_number}</h3>
                          <StateBadge state={selectedState} />
                          {selectedBus.id === ownBusId ? (
                            <span className="badge badge-blue">Your bus</span>
                          ) : null}
                          {selectedTel?.source === "demo" &&
                          (selectedState === "live" || selectedState === "stale") ? (
                            <span className="badge badge-neutral">Demo drive</span>
                          ) : null}
                        </div>
                        <p className={styles.detailRoute}>{selectedBus.route_name}</p>
                      </div>
                    </div>

                    <p className={styles.statusNote}>
                      <i
                        className={`${styles.rowDot} ${styles[`rowDot_${selectedState}`] || ""}`}
                        aria-hidden="true"
                      />
                      <span>{statusNoteText(selectedState, selectedTel, now)}</span>
                    </p>

                    <div className={styles.driverCard}>
                      <Avatar name={driver?.full_name} photoUrl={driver?.photo_url} size="md" />
                      <div className={styles.driverMain}>
                        <span className={styles.kicker}>Fixed driver</span>
                        <span className={styles.driverName}>
                          {driver?.full_name || "Not assigned yet"}
                        </span>
                        {driver?.phone ? (
                          <span className={styles.driverPhone}>{prettyPhone(driver.phone)}</span>
                        ) : (
                          <span className={styles.driverPhone}>
                            {driver ? "No phone on file" : "Assign one from Drivers"}
                          </span>
                        )}
                      </div>
                      {driver?.phone ? (
                        <a
                          className={`btn btn-success ${styles.callBtn}`}
                          href={telHref(driver.phone)}
                          aria-label={`Call driver ${driver.full_name || ""} at ${prettyPhone(driver.phone)}`}
                        >
                          <Phone size={15} aria-hidden="true" />
                          Call
                        </a>
                      ) : null}
                    </div>

                    <div className={styles.infoGrid}>
                      <div className={styles.infoCell}>
                        <div className={styles.infoLabel}>Stops</div>
                        <div className={styles.infoValue}>
                          {stops.length} {stops.length === 1 ? "stop" : "stops"}
                        </div>
                      </div>
                      <div className={styles.infoCell}>
                        <div className={styles.infoLabel}>To campus</div>
                        <div className={styles.infoValue}>
                          {remainingKm !== null &&
                          (selectedState === "live" || selectedState === "stale")
                            ? `${remainingKm.toFixed(1)} km`
                            : "—"}
                        </div>
                      </div>
                      <div className={styles.infoCell}>
                        <div className={styles.infoLabel}>Last update</div>
                        <div className={styles.infoValue}>
                          {selectedTel?.updatedAt ? timeAgo(selectedTel.updatedAt, now) : "Not yet"}
                        </div>
                      </div>
                    </div>

                    <div className={styles.stopsHead}>
                      <span>Route stops</span>
                      <span>
                        {stops.length} {stops.length === 1 ? "stop" : "stops"}
                      </span>
                    </div>
                    {stops.length ? (
                      <ol className={styles.stopsList}>
                        {stops.map((stop, index) => {
                          const isYou = stop.id === ownStopId && selectedBus.id === ownBusId;
                          return (
                            <li
                              key={stop.id}
                              className={`${styles.stopRow} ${isYou ? styles.stopYou : ""}`}
                            >
                              <span className={styles.stopNum} aria-hidden="true">
                                {index + 1}
                              </span>
                              <span className={styles.stopName}>{stop.name}</span>
                              {isYou ? <em className={styles.stopYouTag}>Your stop</em> : null}
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <p className={styles.stopsEmpty}>
                        No stops have been added to this route yet.
                      </p>
                    )}
                  </>
                ) : (
                  <p className={styles.stopsEmpty}>Select a bus to see its driver and route.</p>
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
