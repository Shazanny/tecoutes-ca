"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import type { Callout, CalloutTone } from "@/lib/callouts";

/** Couleur du mot, de son relief et de la lueur, par ton. */
const TONES: Record<CalloutTone, { fill: string; depth: string; glow: string }> = {
  gold: { fill: "#facc15", depth: "#a16207", glow: "rgba(250, 204, 21, 0.55)" },
  green: { fill: "#4ade80", depth: "#15803d", glow: "rgba(74, 222, 128, 0.5)" },
  red: { fill: "#f87171", depth: "#991b1b", glow: "rgba(248, 113, 113, 0.55)" },
  purple: { fill: "#c084fc", depth: "#6b21a8", glow: "rgba(192, 132, 252, 0.5)" },
  cyan: { fill: "#22d3ee", depth: "#0e7490", glow: "rgba(34, 211, 238, 0.5)" },
  orange: { fill: "#fb923c", depth: "#c2410c", glow: "rgba(251, 146, 60, 0.55)" },
};

/** Juste après « Dans la bibliothèque de » : le mot claque au centre de l'écran. */
export const CALLOUT_SHOW_AT_MS = 1500;
/** Temps à l'écran avant de se poser en badge (les votes s'affichent ensuite). */
export const CALLOUT_HOLD_MS = 2300;

/** Relief façon borne d'arcade : contour noir, extrusion vers le bas, lueur. */
function arcadeShadow(tone: CalloutTone) {
  const { depth, glow } = TONES[tone];
  const extrusion = [1, 2, 3, 4, 5, 6].map((y) => `0 ${y}px 0 ${depth}`).join(", ");
  return `${extrusion}, 0 8px 0 #000, 0 12px 24px rgba(0, 0, 0, 0.6), 0 0 48px ${glow}`;
}

/** Grande annonce animée par-dessus l'écran, puis petit badge qui reste dans la révélation. */
export function ArcadeCallout({ callout }: { callout: Callout }) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<"wait" | "show" | "done">("wait");

  useEffect(() => {
    const t1 = setTimeout(() => setPhase("show"), CALLOUT_SHOW_AT_MS);
    const t2 = setTimeout(() => setPhase("done"), CALLOUT_SHOW_AT_MS + CALLOUT_HOLD_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const tone = TONES[callout.tone];

  return (
    <>
      <AnimatePresence>
        {phase === "show" && (
          <motion.div
            key="overlay"
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden px-4"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.35 } }}
            aria-live="polite"
          >
            {!reduce && (
              <>
                {/* Flash blanc à l'impact. */}
                <motion.div
                  className="absolute inset-0 bg-white"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0, 0.4, 0] }}
                  transition={{ duration: 0.45, times: [0, 0.3, 0.45, 1] }}
                />
                {/* Rayons qui tournent derrière le mot. */}
                <motion.div
                  className="absolute aspect-square w-[160vmax] rounded-full"
                  style={{
                    background: `repeating-conic-gradient(from 0deg, ${tone.glow} 0deg 7deg, transparent 7deg 20deg)`,
                    maskImage: "radial-gradient(circle, black 0%, transparent 55%)",
                    WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 55%)",
                  }}
                  initial={{ scale: 0.2, opacity: 0, rotate: 0 }}
                  animate={{ scale: 1, opacity: 0.55, rotate: 40 }}
                  transition={{ scale: { duration: 0.35, delay: 0.12 }, opacity: { duration: 0.3, delay: 0.12 }, rotate: { duration: 2.4, ease: "linear" } }}
                />
                {/* Voile sombre pour détacher le mot. */}
                <motion.div className="absolute inset-0 bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} />
              </>
            )}

            <motion.div
              className="relative flex flex-col items-center gap-4 text-center"
              initial={reduce ? { opacity: 0 } : { x: 0 }}
              animate={reduce ? { opacity: 1 } : { x: [0, 0, -12, 10, -7, 5, -2, 0] }}
              transition={reduce ? { duration: 0.3 } : { duration: 0.5, times: [0, 0.26, 0.36, 0.48, 0.6, 0.72, 0.86, 1] }}
            >
              <motion.span
                className="block -skew-x-6 whitespace-nowrap font-arcade uppercase leading-none"
                style={{
                  color: tone.fill,
                  // Plus le mot est long, plus il est petit : il doit tenir sur la largeur d'un téléphone.
                  fontSize: `clamp(1.8rem, min(18vw, ${Math.round(95 / Math.max(1, callout.word.length))}vw), 7.5rem)`,
                  WebkitTextStroke: "2px #000",
                  textShadow: arcadeShadow(callout.tone),
                }}
                initial={reduce ? false : { scale: 3.4, opacity: 0, rotate: -14 }}
                animate={reduce ? undefined : { scale: 1, opacity: 1, rotate: -5 }}
                exit={reduce ? undefined : { scale: 0.6, opacity: 0, y: -30 }}
                transition={{ type: "spring", stiffness: 520, damping: 17, mass: 0.9 }}
              >
                {callout.word}
              </motion.span>
              <motion.span
                className="rounded-md bg-black/75 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-white sm:text-sm"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: reduce ? 0 : 0.3, type: "spring", stiffness: 300, damping: 20 }}
              >
                {callout.line}
              </motion.span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ce qui reste une fois l'annonce passée : un petit badge sous « Dans la bibliothèque de ». */}
      {/* Place réservée dès le début : rien ne bouge quand le badge arrive. */}
      <div className="flex h-9 items-center justify-center">
        {phase === "done" && (
          <motion.div
            initial={{ opacity: 0, scale: 1.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 18 }}
          >
            <span
              className="inline-block -rotate-3 -skew-x-6 rounded-md border-2 border-black px-3 py-0.5 font-arcade text-lg uppercase"
              style={{ background: tone.fill, color: "#000", boxShadow: `0 3px 0 ${tone.depth}, 0 0 18px ${tone.glow}` }}
              title={callout.line}
            >
              {callout.word}
            </span>
          </motion.div>
        )}
      </div>
    </>
  );
}
