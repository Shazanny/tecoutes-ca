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
      {/* Place gardée sous « sur 18 » : l'écran ne bouge pas quand le pop-up arrive. */}
      <div className="h-24" />

      {/* Compte à rebours en pop-up plein écran, comme les annonces. Le fond et les rayons restent
          les mêmes du 3 au GO! (ils tournent sans s'arrêter, seule leur couleur change) : seuls les
          chiffres claquent, rien ne donne l'impression que la page se recharge. */}
      <AnimatePresence>
        {showCount && (
          <motion.div
            key="countdown"
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: 0.25 }}
            aria-live="polite"
          >
            <div className="absolute inset-0 bg-black/55" />
            {!reduce && (
              <>
                {/* Lueur colorée : passe d'une couleur à l'autre en douceur. */}
                <motion.div
                  className="absolute aspect-square w-[120vmax] rounded-full"
                  style={{ maskImage: "radial-gradient(circle, black 0%, transparent 45%)", WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 45%)" }}
                  animate={{ backgroundColor: colors.glow }}
                  transition={{ duration: 0.3 }}
                />
                {/* Rayons : un seul jeu pour tout le compte à rebours, rotation continue. */}
                <motion.div
                  className="absolute aspect-square w-[160vmax] rounded-full"
                  style={{
                    background: "repeating-conic-gradient(from 0deg, rgba(255,255,255,0.13) 0deg 7deg, transparent 7deg 20deg)",
                    maskImage: "radial-gradient(circle, black 0%, transparent 55%)",
                    WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 55%)",
                  }}
                  initial={{ scale: 0.4, rotate: 0 }}
                  animate={{ scale: 1, rotate: 360 }}
                  transition={{ scale: { duration: 0.4 }, rotate: { duration: 9, ease: "linear", repeat: Infinity } }}
                />
              </>
            )}

            <AnimatePresence mode="popLayout">
              <motion.div key={step} className="relative flex items-center justify-center">
                {!reduce && (
                  <>
                    {/* Flash et onde de choc à chaque chiffre. */}
                    <motion.div
                      className="pointer-events-none absolute h-64 w-64 rounded-full"
                      style={{ background: `radial-gradient(circle, ${colors.glow} 0%, transparent 70%)` }}
                      initial={{ scale: 0.3, opacity: 1 }}
                      animate={{ scale: 1.6, opacity: 0 }}
                      transition={{ duration: 0.5, ease: "easeOut" }}
                    />
                    <motion.div
                      className="pointer-events-none absolute h-32 w-32 rounded-full border-4"
                      style={{ borderColor: colors.fill }}
                      initial={{ scale: 0.5, opacity: 0.9 }}
                      animate={{ scale: 3, opacity: 0 }}
                      transition={{ duration: 0.6, ease: "easeOut", delay: 0.06 }}
                    />
                  </>
                )}
                <motion.span
                  className="relative block -skew-x-6 font-arcade leading-none"
                  style={{
                    color: colors.fill,
                    fontSize: step === "GO!" ? "clamp(5rem, 30vw, 11rem)" : "clamp(7rem, 42vw, 15rem)",
                    WebkitTextStroke: "3px #000",
                    textShadow: arcadeShadow(tone),
                  }}
                  initial={reduce ? { opacity: 0 } : { scale: 3.2, opacity: 0, rotate: tilt * -3 }}
                  animate={reduce ? { opacity: 1 } : { scale: 1, opacity: 1, rotate: tilt }}
                  exit={reduce ? { opacity: 0 } : { scale: 0.5, opacity: 0, rotate: tilt * 2, transition: { duration: 0.16 } }}
                  transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 560, damping: 16, mass: 0.8 }}
                >
                  {step}
                </motion.span>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
