"use client";

import NumberFlow from "@number-flow/react";
import { ArrowDown, ArrowUp, Crown, Flame } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { TIMING, type RoomState, type RoundView } from "@/lib/types";
import { Avatar, PlayerName } from "../ui";
import { PhaseFooter } from "./shared";

type Row = { id: string; prev: number; points: number; gained: number; streak: number };

function order(rows: Row[], key: "prev" | "points", tieBreak: Row[] = rows) {
  // À égalité, on garde l'ordre précédent : personne ne « dépasse » quelqu'un qui a autant de points.
  return [...rows].sort((a, b) => b[key] - a[key] || tieBreak.indexOf(a) - tieBreak.indexOf(b));
}

/** Rang avec ex æquo : 1 + nombre de joueurs qui ont strictement plus de points. */
function rankOf(rows: Row[], row: Row, key: "prev" | "points") {
  return 1 + rows.filter((r) => r[key] > row[key]).length;
}

/** Classement entre deux manches : on part de l'ordre d'avant, puis les places changent. */
export function Leaderboard({ state, round, now, onNext }: { state: RoomState; round: RoundView; now: number; onNext?: () => void }) {
  const [after, setAfter] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAfter(true), 900);
    return () => clearTimeout(t);
  }, []);

  const rows: Row[] = state.players.map((p) => {
    const s = state.scores.find((x) => x.playerId === p.id);
    const points = s?.points ?? 0;
    const gained = s?.roundPoints ?? 0;
    return { id: p.id, prev: points - gained, points, gained, streak: s?.streak ?? 0 };
  });
  const before = order(rows, "prev");
  const nowOrder = order(rows, "points", before);
  const shown = after ? nowOrder : before;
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
        {shown.map((row, i) => {
          const player = state.players.find((p) => p.id === row.id)!;
          const person = state.presentPersons.find((p) => p.id === player.personId);
          const move = rankOf(rows, row, "prev") - rankOf(rows, row, "points");
          const rank = rankOf(rows, row, after ? "points" : "prev");
          const isMe = row.id === state.me?.playerId;
          return (
            <motion.li
              layout
              key={row.id}
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ layout: { type: "spring", stiffness: 260, damping: 26 }, delay: after ? 0 : i * 0.06 }}
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                rank === 1 && after ? "border-accent bg-accent-soft" : isMe ? "border-muted/60 bg-surface-2" : "border-line bg-surface"
              }`}
            >
              <span className="flex w-7 justify-center text-lg font-bold tabular-nums text-muted">
                {rank === 1 && after ? <Crown size={20} className="text-accent" /> : rank}
              </span>
              <Avatar person={person} size={44} />
              <PlayerName player={player} person={person} className="flex-1" />
              <AnimatePresence>
                {after && row.streak >= 2 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-accent-hover"
                    title={`${row.streak} bonnes réponses d'affilée`}
                  >
                    <Flame size={14} /> {row.streak}
                  </motion.span>
                )}
                {after && move !== 0 && (
                  <motion.span
                    initial={{ opacity: 0, y: move > 0 ? 8 : -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex items-center text-xs font-semibold ${move > 0 ? "text-good" : "text-muted"}`}
                  >
                    {move > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                    {Math.abs(move)}
                  </motion.span>
                )}
              </AnimatePresence>
              <span className="w-24 text-right">
                <span className="block text-lg font-bold tabular-nums">
                  <NumberFlow value={after ? row.points : row.prev} />
                </span>
                <AnimatePresence>
                  {row.gained !== 0 && (
                    <motion.span
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3 }}
                      className={`block text-xs font-semibold ${row.gained > 0 ? "text-good" : "text-accent-hover"}`}
                    >
                      {row.gained > 0 ? "+" : "−"}
                      {Math.abs(row.gained)}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            </motion.li>
          );
        })}
      </motion.ol>

      <PhaseFooter now={now} endsAt={round.phaseEndsAt} startedAt={startedAt} label="Manche suivante" hostLabel="Manche suivante" onHost={onNext} />
    </div>
  );
}
