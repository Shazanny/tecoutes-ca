"use client";

import NumberFlow from "@number-flow/react";
import { Crown, Home, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { roomAction } from "@/lib/client";
import type { RoomState } from "@/lib/types";
import { fireConfetti } from "./game/shared";
import { TitlesBoard } from "./game/Titles";
import { Avatar, Cover, ErrorText, PlayerName } from "./ui";

export function ranking(state: RoomState) {
  return state.players
    .map((p) => ({ player: p, score: state.scores.find((s) => s.playerId === p.id) ?? { points: 0, correct: 0 } }))
    .sort((a, b) => b.score.points - a.score.points || b.score.correct - a.score.correct);
}

// Dévoilement du podium : 3e, puis 2e, puis 1er, puis le reste.
const STEPS = [800, 1900, 3100, 4300];

export function Results({ state, refresh }: { state: RoomState; refresh: () => void }) {
  const rows = ranking(state);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === id);
  const totalPlayers = state.players.length;

  useEffect(() => {
    const timers = STEPS.map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    timers.push(setTimeout(() => fireConfetti("big"), STEPS[2]));
    return () => timers.forEach(clearTimeout);
  }, []);

  // Ordre d'apparition : 3e (step 1), 2e (step 2), 1er (step 3).
  const podium = [
    { rank: 2, row: rows[1], height: 120, showAt: 2 },
    { rank: 1, row: rows[0], height: 170, showAt: 3 },
    { rank: 3, row: rows[2], height: 85, showAt: 1 },
  ].filter((p) => p.row);
  const rest = rows.slice(3);

  return (
    <div className="space-y-8">
      <section className="card space-y-8 p-5 sm:p-8">
        <motion.h1 initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="text-center text-3xl font-bold sm:text-4xl">
          Podium
        </motion.h1>

        <div className="flex items-end justify-center gap-3 sm:gap-5">
          {podium.map(({ rank, row, height, showAt }) => {
            const person = personOf(row.player.personId);
            const visible = step >= showAt;
            return (
              <div key={row.player.id} className="flex w-28 flex-col items-center sm:w-36">
                <motion.div
                  initial={{ opacity: 0, y: 30, scale: 0.6 }}
                  animate={visible ? { opacity: 1, y: 0, scale: 1 } : {}}
                  transition={{ type: "spring", stiffness: 240, damping: 16 }}
                  className="mb-3 flex flex-col items-center gap-2 text-center"
                >
                  {rank === 1 && (
                    <motion.span initial={{ rotate: -30, scale: 0 }} animate={visible ? { rotate: 0, scale: 1 } : {}} transition={{ delay: 0.25, type: "spring" }}>
                      <Crown className="text-accent" size={30} />
                    </motion.span>
                  )}
                  <Avatar person={person} size={rank === 1 ? 84 : 64} />
                  <PlayerName player={row.player} person={person} className="items-center text-center" />
                  <span className="text-lg font-bold tabular-nums">
                    <NumberFlow value={visible ? row.score.points : 0} /> pts
                  </span>
                  {rows.some((o) => o.player.id !== row.player.id && o.score.points === row.score.points) && (
                    <span className="-mt-1 text-xs text-muted">ex æquo</span>
                  )}
                </motion.div>
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: visible ? height : 8 }}
                  transition={{ type: "spring", stiffness: 140, damping: 18 }}
                  className={`flex w-full items-start justify-center rounded-t-xl pt-3 text-3xl font-black ${rank === 1 ? "bg-accent text-white" : "bg-surface-2 text-muted"}`}
                >
                  {visible && rank}
                </motion.div>
              </div>
            );
          })}
        </div>

        <motion.div initial={{ opacity: 0 }} animate={step >= 4 ? { opacity: 1 } : {}} className="space-y-4">
          {rest.length > 0 && (
            <ol className="space-y-2">
              {rest.map(({ player, score }, i) => {
                const person = personOf(player.personId);
                return (
                  <li key={player.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
                    <span className="w-7 text-center font-bold text-muted">{i + 4}</span>
                    <Avatar person={person} size={40} />
                    <PlayerName player={player} person={person} className="flex-1" />
                    <span className="font-bold tabular-nums">{score.points} pts</span>
                  </li>
                );
              })}
            </ol>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            {state.me?.isHost && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className="btn btn-primary flex-1 py-3"
                onClick={() =>
                  roomAction(state.code, "restart")
                    .then(refresh)
                    .catch((e: Error) => setError(e.message))
                }
              >
                <RotateCcw size={16} /> Rejouer avec les mêmes joueurs
              </motion.button>
            )}
            <Link href="/" className="btn btn-ghost flex-1 py-3">
              <Home size={16} /> Retour à l&apos;accueil
            </Link>
          </div>
          <ErrorText>{error}</ErrorText>
        </motion.div>
      </section>

      {step >= 4 && state.titles && state.titles.length > 0 && <TitlesBoard state={state} titles={state.titles} />}

      {step >= 4 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Les morceaux de chacun</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {state.recap?.map((r, i) => {
              const person = personOf(r.personId);
              return (
                <motion.div key={r.personId} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className="card space-y-3">
                  <div className="flex items-center gap-3">
                    <Avatar person={person} size={40} />
                    <h3 className="font-semibold">{person?.name}</h3>
                  </div>
                  <ul className="space-y-2">
                    {r.tracks.map((t) => (
                      <li key={`${t.title}-${t.artist}`} className="flex items-center gap-3 text-sm">
                        <Cover src={t.cover} size={40} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{t.title}</span>
                          <span className="block truncate text-xs text-muted">
                            {t.artist}
                            {t.genre && <span className="text-muted/70"> · {t.genre}</span>}
                          </span>
                        </span>
                        {(t.likes > 0 || t.dislikes > 0) && (
                          <span className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted">
                            {t.likes > 0 && (
                              <span className="flex items-center gap-0.5 text-good">
                                <ThumbsUp size={12} /> {t.likes}
                              </span>
                            )}
                            {t.dislikes > 0 && (
                              <span className="flex items-center gap-0.5 text-accent-hover">
                                <ThumbsDown size={12} /> {t.dislikes}
                              </span>
                            )}
                          </span>
                        )}
                        <span className="text-xs text-muted" title={t.foundBy.map((id) => state.players.find((p) => p.id === id)?.pseudo).join(", ")}>
                          trouvé {t.foundBy.length}/{totalPlayers}
                        </span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
