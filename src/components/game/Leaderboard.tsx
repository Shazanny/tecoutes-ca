"use client";

import NumberFlow from "@number-flow/react";
import { ArrowDown, ArrowUp, Crown, Flame } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { leaderboard } from "@/lib/leaderboard";
import { TIMING, type RoomState, type RoundView } from "@/lib/types";
import { Avatar, PlayerName } from "../ui";
import { PhaseFooter } from "./shared";

/** Déroulé (ms) : les lignes arrivent, les points de la manche surgissent, puis tout bascule. */
const GAINS_AT = 450;
const GAIN_STEP = 70;
const SWAP_AT = 1500;

/** Classement entre deux manches : on part de l'ordre d'avant, les points de la manche s'ajoutent, puis les places changent. */
export function Leaderboard({ state, round, now, onNext }: { state: RoomState; round: RoundView; now: number; onNext?: () => void }) {
  const reduce = useReducedMotion();
  const [after, setAfter] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAfter(true), SWAP_AT);
    return () => clearTimeout(t);
  }, []);

  const { before, after: afterOrder } = leaderboard(
    state.players.map((p) => p.id),
    state.scores,
  );
  const shown = after ? afterOrder : before;
  const startedAt = round.phaseEndsAt ? round.phaseEndsAt - TIMING.scoreboard : null;

  return (
    <div className="space-y-6">
      <div className="text-center">
        <motion.h2 initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-3xl font-bold">
          Classement
        </motion.h2>
        <p className="text-sm text-muted">
          après la manche {round.index + 1} sur {round.total}
        </p>
      </div>

      <motion.ol layout className="space-y-2">
        {shown.map((row) => {
          const player = state.players.find((p) => p.id === row.id)!;
          const person = state.presentPersons.find((p) => p.id === player.personId);
          const rank = after ? row.rankAfter : row.rankBefore;
          const leader = after && row.rankAfter === 1 && row.points > 0;
          const isMe = row.id === state.me?.playerId;
          const beforeIndex = before.indexOf(row);
          // Éclat au moment où les places changent : vert si on monte, rouge si on se fait doubler.
          const flash = after && !reduce && row.move !== 0 ? (row.move > 0 ? "rgba(34,197,94,0.55)" : "rgba(239,68,68,0.45)") : null;
          return (
            <motion.li
              layout
              key={row.id}
              initial={{ opacity: 0, x: -30 }}
              animate={{
                opacity: 1,
                x: 0,
                scale: flash && row.move > 0 ? [1, 1.035, 1] : 1,
                boxShadow: flash ? [`0 0 0 0 ${flash}`, `0 0 22px 2px ${flash}`, "0 0 0 0 rgba(0,0,0,0)"] : "0 0 0 0 rgba(0,0,0,0)",
              }}
              transition={{
                layout: { type: "spring", stiffness: 230, damping: 22 },
                opacity: { delay: beforeIndex * 0.06 },
                x: { delay: beforeIndex * 0.06, type: "spring", stiffness: 300, damping: 24 },
                scale: { duration: 0.6, delay: 0.15 },
                boxShadow: { duration: 1.1, delay: 0.15 },
              }}
              className={`relative flex items-center gap-3 rounded-xl border p-3 ${
                leader ? "border-accent bg-accent-soft" : isMe ? "border-muted/60 bg-surface-2" : "border-line bg-surface"
              }`}
            >
              <span className="relative flex w-7 justify-center text-lg font-bold tabular-nums text-muted">
                <AnimatePresence mode="popLayout" initial={false}>
                  {leader ? (
                    <motion.span
                      key="crown"
                      initial={reduce ? { opacity: 0 } : { y: -26, rotate: -30, scale: 0.4, opacity: 0 }}
                      animate={{ y: 0, rotate: 0, scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 12, delay: 0.25 }}
                    >
                      <Crown size={20} className="text-accent" />
                    </motion.span>
                  ) : (
                    <motion.span key={`rank-${rank}`} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
                      {rank}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
              <Avatar person={person} size={44} />
              {/* Nom en entier, badges (série, places) en dessous : rien n'est coupé sur mobile. */}
              <div className="min-w-0 flex-1">
                <PlayerName player={player} person={person} />
                <div className="mt-1 flex min-h-0 flex-wrap items-center gap-1 empty:hidden">
                  <AnimatePresence>
                    {after && row.streak >= 2 && (
                      <motion.span
                        key="streak"
                        initial={{ scale: 0, rotate: -20 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 400, damping: 14, delay: 0.35 }}
                        className="flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-accent-hover"
                        title={`${row.streak} bonnes réponses d'affilée`}
                      >
                        <motion.span
                          animate={reduce ? undefined : { scale: [1, 1.25, 0.95, 1.15, 1], rotate: [0, -8, 6, -4, 0] }}
                          transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 0.4 }}
                          className="flex"
                        >
                          <Flame size={14} />
                        </motion.span>
                        {row.streak}
                      </motion.span>
                    )}
                    {after && row.move !== 0 && (
                      <motion.span
                        key="move"
                        initial={{ opacity: 0, y: row.move > 0 ? 14 : -14, scale: 0.5 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: "spring", stiffness: 500, damping: 13, delay: 0.3 }}
                        className={`flex items-center rounded-full px-1.5 py-0.5 text-xs font-bold ${
                          row.move > 0 ? "bg-good/15 text-good" : "bg-accent/15 text-accent-hover"
                        }`}
                        title={
                          row.move > 0
                            ? `${row.move} place${row.move > 1 ? "s" : ""} gagnée${row.move > 1 ? "s" : ""}`
                            : `${-row.move} place${row.move < -1 ? "s" : ""} perdue${row.move < -1 ? "s" : ""}`
                        }
                      >
                        {row.move > 0 ? <ArrowUp size={14} strokeWidth={3} /> : <ArrowDown size={14} strokeWidth={3} />}
                        {Math.abs(row.move)}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <span className="relative w-20 shrink-0 text-right">
                <span className="block text-lg font-bold tabular-nums">
                  <NumberFlow value={after ? row.points : row.prev} />
                </span>
                {/* Points de la manche : ils surgissent, puis s'envolent dans le total quand il se met à jour. */}
                <AnimatePresence>
                  {row.gained !== 0 && !after && (
                    <motion.span
                      key="gained"
                      initial={{ opacity: 0, scale: 0.4, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -22, scale: 0.7, transition: { duration: 0.35 } }}
                      transition={{ type: "spring", stiffness: 500, damping: 15, delay: (GAINS_AT + beforeIndex * GAIN_STEP) / 1000 }}
                      className={`absolute right-0 top-full -mt-0.5 rounded-full px-1.5 text-xs font-bold ${
                        row.gained > 0 ? "bg-good/15 text-good" : "bg-accent/15 text-accent-hover"
                      }`}
                    >
                      {row.gained > 0 ? "+" : "−"}
                      {Math.abs(row.gained)}
                    </motion.span>
                  )}
                </AnimatePresence>
                {after && row.gained !== 0 && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                    className={`block text-xs font-semibold ${row.gained > 0 ? "text-good" : "text-accent-hover"}`}
                  >
                    {row.gained > 0 ? "+" : "−"}
                    {Math.abs(row.gained)}
                  </motion.span>
                )}
              </span>
            </motion.li>
          );
        })}
      </motion.ol>

      <PhaseFooter now={now} endsAt={round.phaseEndsAt} startedAt={startedAt} label="Manche suivante" hostLabel="Manche suivante" onHost={onNext} />
    </div>
  );
}
