"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { CalloutTone } from "@/lib/callouts";
import type { RoundView } from "@/lib/types";
import { arcadeShadow, TONES } from "./ArcadeCallout";

/** Compte à rebours style arcade : une couleur et une inclinaison par étape, « GO! » à la fin. */
const STEPS: Record<string, { tone: CalloutTone; tilt: number }> = {
  "3": { tone: "cyan", tilt: -7 },
  "2": { tone: "purple", tilt: 6 },
  "1": { tone: "orange", tilt: -5 },
  "GO!": { tone: "green", tilt: -4 },
};
/** « GO! » occupe la fin de la dernière seconde, juste avant l'extrait. */
const GO_MS = 350;

/** Annonce de la manche : « Manche 3 sur 18 », puis 3, 2, 1, GO! en style arcade. */
export function Intro({ round, now }: { round: RoundView; now: number }) {
  const reduce = useReducedMotion();
  const left = round.startsAt ? Math.max(0, round.startsAt - now) : 0;
  const count = Math.ceil(left / 1000);
  const showCount = left <= 3000 && left > 0;
  const step = left <= GO_MS ? "GO!" : String(count);
  const { tone, tilt } = STEPS[step] ?? STEPS["1"];
  const colors = TONES[tone];
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-8 text-center">
      <motion.p
        initial={{ opacity: 0, letterSpacing: "0.6em" }}
        animate={{ opacity: 1, letterSpacing: "0.3em" }}
        transition={{ duration: 0.6 }}
        className="text-sm font-semibold uppercase text-muted"
      >
        {round.isLast ? "Dernière manche" : round.index === 0 ? "C'est parti" : "Manche suivante"}
      </motion.p>
      <motion.div
        initial={{ scale: 0.4, opacity: 0, rotate: -6 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        className="flex items-baseline gap-3"
      >
        <span className="text-4xl font-bold sm:text-5xl">Manche</span>
        <span className="text-7xl font-black text-accent sm:text-8xl">{round.index + 1}</span>
      </motion.div>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="text-muted">
        sur {round.total}
      </motion.p>
      <div className="relative flex h-40 w-full items-center justify-center">
        <AnimatePresence mode="popLayout">
          {showCount && (
            <motion.div key={step} className="absolute inset-0 flex items-center justify-center">
              {!reduce && (
                <>
                  {/* Rayons qui tournent derrière le chiffre. */}
                  <motion.div
                    className="pointer-events-none absolute aspect-square w-80 rounded-full"
                    style={{
                      background: `repeating-conic-gradient(from 0deg, ${colors.glow} 0deg 8deg, transparent 8deg 22deg)`,
                      maskImage: "radial-gradient(circle, black 0%, transparent 62%)",
                      WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 62%)",
                    }}
                    initial={{ scale: 0.3, opacity: 0, rotate: 0 }}
                    animate={{ scale: 1, opacity: 0.7, rotate: tilt > 0 ? -35 : 35 }}
                    exit={{ opacity: 0 }}
                    transition={{ scale: { duration: 0.3 }, opacity: { duration: 0.2 }, rotate: { duration: 1.2, ease: "linear" } }}
                  />
                  {/* Onde de choc à l'impact. */}
                  <motion.div
                    className="pointer-events-none absolute h-28 w-28 rounded-full border-4"
                    style={{ borderColor: colors.fill }}
                    initial={{ scale: 0.5, opacity: 0.9 }}
                    animate={{ scale: 2.6, opacity: 0 }}
                    transition={{ duration: 0.55, ease: "easeOut", delay: 0.08 }}
                  />
                </>
              )}
              <motion.span
                className="relative block -skew-x-6 font-arcade leading-none"
                style={{
                  color: colors.fill,
                  fontSize: step === "GO!" ? "clamp(4rem, 22vw, 8rem)" : "clamp(5.5rem, 30vw, 10rem)",
                  WebkitTextStroke: "3px #000",
                  textShadow: arcadeShadow(tone),
                }}
                initial={reduce ? { opacity: 0 } : { scale: 3, opacity: 0, rotate: tilt * -3 }}
                animate={reduce ? { opacity: 1 } : { scale: 1, opacity: 1, rotate: tilt }}
                exit={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0, rotate: tilt * 2, transition: { duration: 0.18 } }}
                transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 560, damping: 16, mass: 0.8 }}
              >
                {step}
              </motion.span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
