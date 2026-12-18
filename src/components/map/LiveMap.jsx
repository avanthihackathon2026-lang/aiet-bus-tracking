"use client";

// Client-only Leaflet wrapper. Leaflet reads `window` at import time, so the actual map
// component is loaded with next/dynamic + ssr: false (docs/RULES.md).
import dynamic from "next/dynamic";

const MapCanvas = dynamic(() => import("./MapCanvas"), {
  ssr: false,
  loading: () => (
    <div
      className="map-loading"
      role="status"
      aria-live="polite"
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        placeItems: "center",
        background: "#e7edf5",
        color: "#475569",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14 }}>
        <span className="spinner spinner-dark" aria-hidden="true" />
        Loading map…
      </div>
    </div>
  ),
});

export default function LiveMap(props) {
  return <MapCanvas {...props} />;
}
