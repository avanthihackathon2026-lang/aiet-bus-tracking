"use client";

// Remotion composition: a looping, frame-accurate "live route" motion graphic
// played inside the app with @remotion/player (login brand panel + empty states).
import {
  AbsoluteFill,
  Easing,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { BusFront, Check, Phone } from "lucide-react";

export const ROUTE_LOOP_FPS = 30;
export const ROUTE_LOOP_DURATION = 330; // 11 seconds
export const ROUTE_LOOP_W = 1040;
export const ROUTE_LOOP_H = 560;

const CONTROL_POINTS = [
  [74, 342],
  [196, 388],
  [316, 300],
  [428, 372],
  [544, 318],
  [652, 238],
  [762, 304],
  [852, 196],
  [952, 152],
];

const STOPS = [
  { name: "RTC Complex", ctrl: 0, side: "below" },
  { name: "Gurudwara Jn", ctrl: 1, side: "above" },
  { name: "Hanumanthawaka", ctrl: 2, side: "below" },
  { name: "Rushikonda", ctrl: 3, side: "above" },
  { name: "Madhurawada", ctrl: 5, side: "above", studentStop: true },
  { name: "Anandapuram", ctrl: 7, side: "above" },
  { name: "AIET Campus", ctrl: 8, side: "below" },
];

function catmullRom(points, samplesPerSeg) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

const SAMPLES = 18;
const ROUTE = catmullRom(CONTROL_POINTS, SAMPLES);
const CUM = [0];
for (let i = 1; i < ROUTE.length; i++) {
  CUM.push(CUM[i - 1] + Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]));
}
const TOTAL = CUM[CUM.length - 1];

function pointAt(t) {
  const target = Math.max(0, Math.min(1, t)) * TOTAL;
  let lo = 0;
  let hi = CUM.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (CUM[mid] <= target) lo = mid;
    else hi = mid;
  }
  const seg = CUM[hi] - CUM[lo] || 1;
  const f = (target - CUM[lo]) / seg;
  return {
    x: ROUTE[lo][0] + (ROUTE[hi][0] - ROUTE[lo][0]) * f,
    y: ROUTE[lo][1] + (ROUTE[hi][1] - ROUTE[lo][1]) * f,
  };
}

const STOP_FRACTIONS = STOPS.map((s) => {
  const stopPoint = CONTROL_POINTS[s.ctrl];
  let best = 0;
  let bestD = Infinity;
  ROUTE.forEach((p, idx) => {
    const d = Math.hypot(p[0] - stopPoint[0], p[1] - stopPoint[1]);
    if (d < bestD) {
      bestD = d;
      best = idx;
    }
  });
  return {
    ...s,
    x: stopPoint[0],
    y: stopPoint[1],
    fraction: CUM[best] / TOTAL,
  };
});

const POLYLINE = ROUTE.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

export function RouteLoop() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Route draw-in over the first 1.5 seconds
  const draw = interpolate(frame, [0, 42], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  // Bus progress across the route (holds briefly at start and end)
  const busStart = 22;
  const busEnd = ROUTE_LOOP_DURATION - 46;
  const t = interpolate(frame, [busStart, busEnd], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.quad),
  });
  const bus = pointAt(t);

  // Heading vector for a subtle direction arrow
  const ahead = pointAt(Math.min(1, t + 0.012));
  const angle = (Math.atan2(ahead.y - bus.y, ahead.x - bus.x) * 180) / Math.PI;

  // ETA countdown from 8 → 0 minutes, synced to the bus's progress to "Your stop" (Madhurawada)
  const studentStop = STOP_FRACTIONS.find((s) => s.studentStop);
  const stopT = studentStop?.fraction ?? 0.55;
  const toStop = Math.max(0, Math.min(1, t / stopT));
  const eta = Math.max(0, Math.ceil((1 - toStop) * 8));
  const arrived = t >= stopT - 0.005;

  // Looping pulse
  const pulse = (Math.sin((frame / fps) * Math.PI * 2 * 0.8) + 1) / 2;
  const liveDot = 0.45 + 0.55 * pulse;

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(150deg, #0A1A36 0%, #0E2448 48%, #123163 100%)",
        fontFamily: "var(--font-sans), 'Segoe UI', system-ui, sans-serif",
        color: "#F8FAFC",
        overflow: "hidden",
      }}
    >
      {/* Soft ambient glows */}
      <div
        style={{
          position: "absolute",
          width: 460,
          height: 460,
          left: -140,
          top: -160,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(59,130,246,0.34) 0%, rgba(59,130,246,0) 70%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 420,
          height: 420,
          right: -120,
          bottom: -160,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(22,163,74,0.22) 0%, rgba(22,163,74,0) 70%)",
        }}
      />

      {/* Faint map grid */}
      <svg width={ROUTE_LOOP_W} height={ROUTE_LOOP_H} style={{ position: "absolute", inset: 0, opacity: 0.16 }}>
        {Array.from({ length: 14 }).map((_, i) => (
          <line key={`v${i}`} x1={i * 80} y1={0} x2={i * 80} y2={ROUTE_LOOP_H} stroke="#9DB6E0" strokeWidth={1} />
        ))}
        {Array.from({ length: 8 }).map((_, i) => (
          <line key={`h${i}`} x1={0} y1={i * 80} x2={ROUTE_LOOP_W} y2={i * 80} stroke="#9DB6E0" strokeWidth={1} />
        ))}
      </svg>

      {/* Header */}
      <div
        style={{
          position: "absolute",
          left: 34,
          top: 28,
          right: 34,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "7px 12px",
              borderRadius: 999,
              background: "rgba(22,163,74,0.2)",
              border: "1px solid rgba(74,222,128,0.5)",
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#BBF7D0",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "#4ADE80",
                opacity: liveDot,
                boxShadow: `0 0 ${6 + pulse * 8}px rgba(74,222,128,0.9)`,
              }}
            />
            LIVE
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.015em", color: "#FFFFFF" }}>
            AIET-04 <span style={{ color: "#A9BCDC", fontWeight: 500 }}>· Madhurawada Express</span>
          </div>
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: "#A9BCDC",
            padding: "6px 11px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.07)",
            border: "1px solid rgba(255,255,255,0.12)",
          }}
        >
          Updated every 3s
        </div>
      </div>

      {/* Route canvas with a gentle camera push-in */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${1 + 0.03 * t})`,
          transformOrigin: `${bus.x}px ${bus.y}px`,
        }}
      >
        <svg width={ROUTE_LOOP_W} height={ROUTE_LOOP_H} style={{ position: "absolute", inset: 0 }}>
          <defs>
            <linearGradient id="routeStroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>

          {/* Base road */}
          <polyline
            points={POLYLINE}
            fill="none"
            stroke="rgba(255,255,255,0.13)"
            strokeWidth={12}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Animated live path */}
          <polyline
            points={POLYLINE}
            fill="none"
            stroke="url(#routeStroke)"
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - draw}
            style={{ filter: "drop-shadow(0 0 8px rgba(96,165,250,0.55))" }}
          />
        </svg>

        {/* Stops */}
        {STOP_FRACTIONS.map((stop, idx) => {
          const passed = t >= stop.fraction - 0.004;
          const isNext = !passed && t < stop.fraction && idx === STOP_FRACTIONS.findIndex((s) => t < s.fraction - 0.004);
          const appear = interpolate(draw, [stop.fraction * 0.85, Math.min(1, stop.fraction * 0.85 + 0.18)], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          const isStudent = Boolean(stop.studentStop);
          const labelAbove = stop.side === "above";
          const lastStop = idx === STOP_FRACTIONS.length - 1;

          return (
            <div key={stop.name} style={{ opacity: appear }}>
              {/* Node */}
              <div
                style={{
                  position: "absolute",
                  left: stop.x - (isStudent ? 13 : 9),
                  top: stop.y - (isStudent ? 13 : 9),
                  width: isStudent ? 26 : 18,
                  height: isStudent ? 26 : 18,
                  borderRadius: "50%",
                  background: passed ? "#16A34A" : isStudent ? "#D97706" : "#0E2448",
                  border: `3px solid ${passed ? "#4ADE80" : isStudent ? "#FCD34D" : isNext ? "#93C5FD" : "#64748B"}`,
                  boxShadow: isNext ? `0 0 0 ${4 + pulse * 6}px rgba(147,197,253,0.22)` : "none",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                {passed ? <Check size={12} color="#fff" strokeWidth={3.2} /> : null}
              </div>

              {/* Label */}
              <div
                style={{
                  position: "absolute",
                  left: lastStop ? stop.x - 120 : stop.x - 70,
                  width: lastStop ? 130 : 140,
                  top: labelAbove ? stop.y - 44 : stop.y + 20,
                  textAlign: lastStop ? "right" : "center",
                  fontSize: 13.5,
                  fontWeight: passed ? 500 : 650,
                  color: passed ? "#8FA6CB" : "#E2ECFF",
                  whiteSpace: "nowrap",
                }}
              >
                {stop.name}
              </div>

              {isStudent ? (
                <div
                  style={{
                    position: "absolute",
                    left: stop.x - 46,
                    top: stop.y - 74,
                    width: 92,
                    textAlign: "center",
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: "0.06em",
                    color: "#FDE68A",
                    textTransform: "uppercase",
                  }}
                >
                  Your stop
                </div>
              ) : null}
            </div>
          );
        })}

        {/* Bus marker */}
        <div
          style={{
            position: "absolute",
            left: bus.x - 26,
            top: bus.y - 26,
            width: 52,
            height: 52,
            borderRadius: "50%",
            background: "linear-gradient(140deg, #3B82F6, #1D4ED8)",
            border: "3px solid #FFFFFF",
            boxShadow: "0 14px 26px -10px rgba(0,0,0,0.65), 0 0 0 8px rgba(59,130,246,0.18)",
            display: "grid",
            placeItems: "center",
          }}
        >
          <div style={{ transform: `rotate(${angle * 0.15}deg)` }}>
            <BusFront size={26} color="#FFFFFF" strokeWidth={2.2} />
          </div>
        </div>
        {/* Bus ping ring while moving */}
        {t > 0 && t < 1 ? (
          <div
            style={{
              position: "absolute",
              left: bus.x - 26,
              top: bus.y - 26,
              width: 52,
              height: 52,
              borderRadius: "50%",
              border: "2px solid rgba(147,197,253,0.8)",
              transform: `scale(${1 + pulse * 0.55})`,
              opacity: 1 - pulse * 0.85,
            }}
          />
        ) : null}
      </div>

      {/* ETA card */}
      <div
        style={{
          position: "absolute",
          left: 30,
          bottom: 26,
          display: "flex",
          alignItems: "center",
          gap: 16,
          padding: "16px 20px",
          borderRadius: 20,
          background: "rgba(7,18,38,0.78)",
          border: "1px solid rgba(255,255,255,0.14)",
          boxShadow: "0 24px 50px -22px rgba(0,0,0,0.7)",
          minWidth: 318,
        }}
      >
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: 16,
            background: arrived ? "rgba(22,163,74,0.22)" : "rgba(37,99,235,0.28)",
            border: `1px solid ${arrived ? "rgba(74,222,128,0.55)" : "rgba(147,197,253,0.5)"}`,
            display: "grid",
            placeItems: "center",
            flex: "none",
          }}
        >
          {arrived ? (
            <Check size={26} color="#4ADE80" strokeWidth={2.6} />
          ) : (
            <div style={{ textAlign: "center", lineHeight: 1 }}>
              <div style={{ fontFamily: "var(--font-mono), monospace", fontSize: 24, fontWeight: 700, color: "#FFFFFF" }}>
                {String(eta).padStart(2, "0")}
              </div>
              <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: "0.1em", color: "#A9BCDC", marginTop: 3 }}>
                MIN
              </div>
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.09em", color: "#93C5FD", textTransform: "uppercase" }}>
            {arrived ? "Arrived at your stop" : "Arriving at Madhurawada"}
          </div>
          <div style={{ fontSize: 16.5, fontWeight: 650, color: "#FFFFFF", lineHeight: 1.25 }}>
            {arrived
              ? "Look out for AIET-04"
              : `Bus will reach in ${Math.max(eta, 1)} min${eta === 1 ? "" : "s"}`}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#A9BCDC" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Phone size={12} strokeWidth={2.4} /> Driver: Ravi Kumar Naidu
            </span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
}

export default RouteLoop;
