"use client";

import { Player } from "@remotion/player";
import {
  ROUTE_LOOP_DURATION,
  ROUTE_LOOP_FPS,
  ROUTE_LOOP_H,
  ROUTE_LOOP_W,
  RouteLoop,
} from "@/remotion/RouteLoop";
import usePrefersReducedMotion from "@/lib/usePrefersReducedMotion";

/**
 * Remotion-powered "live route" loop shown on the login brand panel.
 * Pauses on a representative still frame for users who prefer reduced motion.
 */
export default function RouteAnimationPlayer({ posterFrame = 196 }) {
  const reduceMotion = usePrefersReducedMotion();

  return (
    <div className="route-player" aria-label="Animated preview: AIET-04 driving its route with a live ETA countdown">
      <Player
        component={RouteLoop}
        durationInFrames={ROUTE_LOOP_DURATION}
        fps={ROUTE_LOOP_FPS}
        compositionWidth={ROUTE_LOOP_W}
        compositionHeight={ROUTE_LOOP_H}
        loop
        initiallyMuted
        autoPlay={!reduceMotion}
        initialFrame={reduceMotion ? posterFrame : 0}
        controls={false}
        clickToPlay={false}
        doubleClickToFullscreen={false}
        spaceKeyToPlayOrPause={false}
        acknowledgeRemotionLicense
        style={{
          width: "100%",
          aspectRatio: `${ROUTE_LOOP_W} / ${ROUTE_LOOP_H}`,
          borderRadius: 20,
          overflow: "hidden",
          display: "block",
        }}
      />
    </div>
  );
}
