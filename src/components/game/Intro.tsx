"use client";

import { AnimatePresence, motion } from "motion/react";
import type { RoundView } from "@/lib/types";

/** Annonce de la manche : « Manche 3 sur 18 », puis 3, 2, 1. */
export function Intro({ round, now }: { round: RoundView; now: number }) {
  const left = round.startsAt ? Math.max(0, round.startsAt - now) : 0;
  const count = Math.ceil(left / 1000);
  const showCount = left <= 3000 && count > 0;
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
      <div className="h-24">
        <AnimatePresence mode="popLayout">
          {showCount && (
            <motion.span
              key={count}
              initial={{ scale: 2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.4, opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-accent text-5xl font-black tabular-nums"
            >
              {count}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
