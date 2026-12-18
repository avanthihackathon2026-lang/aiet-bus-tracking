"use client";

// Imperative Leaflet canvas. Loaded only in the browser via LiveMap (ssr: false).
// Draws: muted base routes, one highlighted route, boarding-point pins, and bus markers
// whose colour reflects live / stale / idle telemetry. Popups are built with fresh data
// every time they open and refresh while open as telemetry ticks in.
import { useEffect, useRef } from "react";
import L from "leaflet";
import { CAMPUS, OSM_ATTRIBUTION, OSM_TILE_URL } from "@/lib/constants";
import { isValidCoord } from "@/lib/geo";
import { escapeHtml } from "@/lib/format";
import { busPosition, liveStateOf } from "@/lib/mapUtils";
import usePrefersReducedMotion from "@/lib/usePrefersReducedMotion";
import { buildBusPopupHtml, buildStopPopupHtml } from "./mapPopups";

function routePoints(bus) {
  return (Array.isArray(bus?.route_polyline) ? bus.route_polyline : []).filter(
    (p) => Array.isArray(p) && isValidCoord(p[0], p[1])
  );
}

function makeBusIcon({ busNumber, state, selected, isMe }) {
  const classes = [
    "bus-marker",
    state === "live" ? "is-live" : "",
    state === "stale" ? "is-stale" : "",
    selected ? "is-selected" : "",
    isMe ? "is-me" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return L.divIcon({
    className: "div-icon",
    html: `<div class="${classes}"><img src="/openmoji/1F68C.svg" alt="" width="24" height="24" /><span class="bus-marker-tag">${escapeHtml(
      busNumber || "Bus"
    )}</span></div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -22],
  });
}

function makeStopIcon({ isYou }) {
  return L.divIcon({
    className: "div-icon",
    html: `<div class="stop-pin-wrap"><div class="stop-pin${isYou ? " is-you" : ""}"><img src="/openmoji/1F68F.svg" alt="" width="18" height="18" /></div>${
      isYou ? '<span class="stop-flag">Your stop</span>' : ""
    }</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 28],
    popupAnchor: [0, -26],
  });
}

export default function MapCanvas(props) {
  const {
    buses,
    telemetry,
    now,
    routeBusIds = [],
    stopBusIds = [],
    highlightBusId = null,
    selectedBusId = null,
    ownBusId = null,
    ownStopId = null,
    studentsByStop = null,
    fitRequest = null,
    ariaLabel = "Map of AIET bus routes and live buses",
  } = props;

  const reduceMotion = usePrefersReducedMotion();
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  // Separate layer groups so a selection change (highlight route / pin toggle) never tears
  // down the bus markers — that keeps an open bus popup open when its marker is clicked.
  const baseGroupRef = useRef(null);
  const busGroupRef = useRef(null);
  const highlightGroupRef = useRef(null);
  const stopsGroupRef = useRef(null);
  const layersRef = useRef(new Map());
  const firstFitRef = useRef(false);
  const reduceMotionRef = useRef(false);
  const latestRef = useRef(props);

  // Keep the newest props readable from Leaflet event handlers. This effect is declared
  // before every other effect so it always runs first on each commit.
  useEffect(() => {
    latestRef.current = props;
    reduceMotionRef.current = reduceMotion;
  });

  function makeBusPopup(bus) {
    const cur = latestRef.current;
    return buildBusPopupHtml({
      bus,
      telemetry: cur.telemetry?.[bus.id] || null,
      isOwnBus: cur.ownBusId === bus.id,
      highlightStopId: cur.ownStopId || null,
      now: cur.now,
    });
  }

  function makeStopPopup(stop, bus) {
    const cur = latestRef.current;
    return buildStopPopupHtml({
      stop,
      bus,
      students: cur.studentsByStop ? cur.studentsByStop[stop.id] || [] : null,
      showStudents: Boolean(cur.studentsByStop),
      isOwnStop: cur.ownStopId === stop.id,
      totalStops: bus?.stops?.length || null,
    });
  }

  function fitTo(ids, animate) {
    const map = mapRef.current;
    if (!map) return;
    const cur = latestRef.current;
    const all = Array.isArray(cur.buses) ? cur.buses : [];
    let list = all;
    if (ids && ids.length) {
      list = all.filter((b) => ids.includes(b.id));
    } else {
      const visible = new Set([
        ...(cur.routeBusIds || []),
        ...(cur.stopBusIds || []),
        ...(cur.highlightBusId ? [cur.highlightBusId] : []),
        ...(cur.ownBusId ? [cur.ownBusId] : []),
      ]);
      if (visible.size) list = all.filter((b) => visible.has(b.id));
    }
    const pts = [];
    for (const bus of list) {
      for (const p of routePoints(bus)) pts.push(p);
      for (const s of bus.stops || []) {
        if (isValidCoord(s.lat, s.lng)) pts.push([s.lat, s.lng]);
      }
      const pos = busPosition(bus, cur.telemetry?.[bus.id] || null);
      if (isValidCoord(pos[0], pos[1])) pts.push(pos);
    }
    if (!pts.length) {
      map.setView([CAMPUS.lat, CAMPUS.lng], 11, { animate: false });
      return;
    }
    map.fitBounds(L.latLngBounds(pts), {
      // Extra room above and below keeps the "YOUR BUS" chip and the bus-number tag in view.
      paddingTopLeft: [44, 62],
      paddingBottomRight: [44, 80],
      maxZoom: 15,
      animate: Boolean(animate) && !reduceMotionRef.current,
      duration: 0.45,
    });
  }

  // 1) Create the map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return undefined;
    const isDesktop = window.matchMedia("(min-width: 900px)").matches;
    const map = L.map(el, {
      zoomControl: false,
      scrollWheelZoom: isDesktop,
      minZoom: 8,
      worldCopyJump: true,
    });
    map.setView([CAMPUS.lat, CAMPUS.lng], 11);
    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
      subdomains: "abc",
    }).addTo(map);
    L.control.zoom({ position: isDesktop ? "bottomright" : "topright" }).addTo(map);
    mapRef.current = map;

    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        try {
          map.invalidateSize({ animate: false });
        } catch {
          /* map already removed */
        }
      });
      ro.observe(el);
    }

    return () => {
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
      baseGroupRef.current = null;
      busGroupRef.current = null;
      highlightGroupRef.current = null;
      stopsGroupRef.current = null;
      layersRef.current = new Map();
      firstFitRef.current = false;
    };
  }, []);

  const routeKey = (routeBusIds || []).join(",");
  const stopKey = (stopBusIds || []).join(",");

  // 2) Base routes (muted) + bus markers. Only rebuilt when the fleet list changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    baseGroupRef.current?.remove();
    busGroupRef.current?.remove();
    const baseGroup = L.layerGroup().addTo(map);
    const busGroup = L.layerGroup().addTo(map);
    baseGroupRef.current = baseGroup;
    busGroupRef.current = busGroup;

    const layers = new Map();
    const allBuses = Array.isArray(buses) ? buses : [];
    const cur = latestRef.current;

    for (const bus of allBuses) {
      if (!routeBusIds?.includes(bus.id)) continue;
      const pts = routePoints(bus);
      if (!pts.length) continue;
      L.polyline(pts, {
        color: "#64748b",
        weight: 3,
        opacity: 0.42,
        lineCap: "round",
        lineJoin: "round",
        interactive: false,
      }).addTo(baseGroup);
    }

    // Bus markers (one per bus, even when idle — they sit at the route source)
    for (const bus of allBuses) {
      const pos = busPosition(bus, cur.telemetry?.[bus.id] || null);
      if (!isValidCoord(pos[0], pos[1])) continue;
      const state = liveStateOf(cur.telemetry?.[bus.id] || null, cur.now);
      const marker = L.marker(pos, {
        icon: makeBusIcon({
          busNumber: bus.bus_number,
          state,
          selected: cur.selectedBusId === bus.id,
          isMe: cur.ownBusId === bus.id,
        }),
        zIndexOffset:
          cur.selectedBusId === bus.id ? 600 : cur.ownBusId === bus.id ? 450 : state === "live" ? 220 : 120,
        keyboard: true,
        title: `${bus.bus_number} — ${bus.route_name}`,
        riseOnHover: true,
      });
      marker.bindPopup(() => makeBusPopup(bus), {
        maxWidth: 300,
        minWidth: 240,
        autoPanPadding: [28, 28],
      });
      // Clicking a bus marker opens its popup AND lets the page select the bus (highlight
      // route, detail panel). Selection is applied in place by the effects below, so the
      // marker — and its open popup — stay alive.
      marker.on("click", () => {
        latestRef.current.onSelectBus?.(bus);
      });
      marker.on("popupopen", (e) => {
        e.popup.setContent(makeBusPopup(bus));
      });
      marker.addTo(busGroup);
      layers.set(bus.id, { bus, marker });
    }
    layersRef.current = layers;

    if (!firstFitRef.current) {
      firstFitRef.current = true;
      fitTo(null, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buses, routeKey]);

  // 3) Highlighted route (casing + accent)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    highlightGroupRef.current?.remove();
    const group = L.layerGroup().addTo(map);
    highlightGroupRef.current = group;
    const allBuses = Array.isArray(buses) ? buses : [];
    const highlightBus = highlightBusId ? allBuses.find((b) => b.id === highlightBusId) : null;
    const pts = highlightBus ? routePoints(highlightBus) : [];
    if (!pts.length) return;
    const line = { lineCap: "round", lineJoin: "round", interactive: false };
    L.polyline(pts, { ...line, color: "#ffffff", weight: 9, opacity: 0.75 }).addTo(group);
    L.polyline(pts, { ...line, color: "#2563eb", weight: 5, opacity: 0.95 }).addTo(group);
  }, [buses, highlightBusId]);

  // 4) Boarding-point pins (only for the buses requested)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    stopsGroupRef.current?.remove();
    const group = L.layerGroup().addTo(map);
    stopsGroupRef.current = group;
    const allBuses = Array.isArray(buses) ? buses : [];
    for (const busId of stopBusIds || []) {
      const bus = allBuses.find((b) => b.id === busId);
      if (!bus) continue;
      for (const stop of bus.stops || []) {
        if (!isValidCoord(stop.lat, stop.lng)) continue;
        const isYou = ownStopId === stop.id;
        const marker = L.marker([stop.lat, stop.lng], {
          icon: makeStopIcon({ isYou }),
          zIndexOffset: isYou ? 320 : 60,
          keyboard: true,
          title: `${stop.name} — boarding point`,
        });
        marker.bindPopup(() => makeStopPopup(stop, bus), {
          maxWidth: 300,
          minWidth: 250,
          autoPanPadding: [28, 28],
        });
        marker.on("click", () => latestRef.current.onSelectStop?.(stop, bus));
        marker.on("popupopen", (e) => {
          e.popup.setContent(makeStopPopup(stop, bus));
        });
        marker.addTo(group);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buses, stopKey, ownStopId]);

  // 3) Live updates — move markers, restyle icons, refresh open bus popups
  useEffect(() => {
    for (const [busId, entry] of layersRef.current) {
      const tel = telemetry?.[busId] || null;
      const state = liveStateOf(tel, now);
      const pos = busPosition(entry.bus, tel);
      if (isValidCoord(pos[0], pos[1])) {
        const ll = entry.marker.getLatLng();
        if (Math.abs(ll.lat - pos[0]) > 1e-7 || Math.abs(ll.lng - pos[1]) > 1e-7) {
          entry.marker.setLatLng(pos);
        }
      }
      const selected = selectedBusId === busId;
      const isMe = ownBusId === busId;
      const markerEl = entry.marker.getElement()?.querySelector(".bus-marker");
      const needsIcon =
        !markerEl ||
        markerEl.classList.contains("is-live") !== (state === "live") ||
        markerEl.classList.contains("is-stale") !== (state === "stale") ||
        markerEl.classList.contains("is-selected") !== selected ||
        markerEl.classList.contains("is-me") !== isMe;
      if (needsIcon) {
        entry.marker.setIcon(
          makeBusIcon({
            busNumber: entry.bus.bus_number,
            state,
            selected,
            isMe,
          })
        );
      }
      entry.marker.setZIndexOffset(selected ? 600 : isMe ? 450 : state === "live" ? 220 : 120);
      const popup = entry.marker.getPopup();
      if (popup && entry.marker.isPopupOpen()) {
        popup.setContent(makeBusPopup(entry.bus));
      }
    }
  }, [telemetry, now, selectedBusId, ownBusId]);

  // 4) Explicit fit requests (selecting a bus from a list, switching views, etc.)
  const fitNonce = fitRequest?.nonce;
  useEffect(() => {
    if (fitNonce === undefined || fitNonce === null) return;
    if (!mapRef.current || !layersRef.current.size) return;
    fitTo(fitRequest?.ids || null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitNonce]);

  return (
    <div
      ref={containerRef}
      className="live-map-canvas"
      role="region"
      aria-label={ariaLabel}
      style={{ width: "100%", height: "100%" }}
    />
  );
}
