"use client";

import NumberFlow from "@number-flow/react";
import { Check, Zap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { roomAction } from "@/lib/client";
import { speedBonus } from "@/lib/scoring";
import { PREVIEW_MS, type RoomState, type RoundView } from "@/lib/types";
import { Avatar, ErrorText } from "../ui";
import { Equalizer, formatSeconds, TimerRing } from "./shared";

/** Phase de vote : le minuteur tourne, chacun choisit à qui appartient le morceau. */
export function Question({ state, round, now, playing }: { state: RoomState; round: RoundView; now: number; playing: boolean }) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  // Temps de réponse : estimé au clic, puis remplacé par celui du serveur.
  const [clickMs, setClickMs] = useState<number | null>(null);
  const myVote = pending ?? round.myVote;
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === id);
  const playerOfPerson = (id: string) => state.players.find((p) => p.personId === id);

  const start = round.startsAt ?? now;
  const end = round.voteEndsAt ?? start + PREVIEW_MS;
  const left = Math.max(0, end - now);
  const fraction = left / (end - start);
  const timeUp = round.voteEndsAt !== null && left <= 0;
  const windowMs = end - start;
  const myMs = clickMs ?? round.myVoteMs;
  const liveBonus = speedBonus(now - start, windowMs);

  const vote = async (personId: string) => {
    if (timeUp || personId === myVote) return;
    setPending(personId);
    setClickMs(Math.max(0, now - start));
    setError("");
    try {
      const res = await roomAction<{ ms?: number }>(state.code, "vote", { trackId: round.trackId, personId });
      if (typeof res?.ms === "number") setClickMs(res.ms);
    } catch (e) {
      setPending(null);
      setClickMs(null);
      setError((e as Error).message);
    }
  };

  const voted = round.votedPlayerIds;
  const cols = state.candidates.length <= 4 ? "sm:grid-cols-2" : "sm:grid-cols-3";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <Equalizer playing={playing && now < start + PREVIEW_MS} />
            <span className="text-sm text-muted">{playing ? "Écoute bien…" : "Le son passe chez l'hôte"}</span>
          </div>
          <h2 className="text-2xl font-bold sm:text-3xl">À qui est ce morceau ?</h2>
          {myVote && myMs !== null ? (
            <motion.p
              key="answered"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex h-5 items-center gap-1.5 text-sm text-muted"
            >
              <Zap size={15} className="text-accent" />
              Répondu en <span className="font-semibold text-text tabular-nums">{formatSeconds(myMs)}</span>
              <span>· +{speedBonus(myMs, windowMs)} de rapidité si c&apos;est juste</span>
            </motion.p>
          ) : (
            !timeUp && (
              <p className="flex h-5 items-center gap-1.5 text-sm text-muted">
                <Zap size={15} className="text-accent" />
                Bonus rapidité
                <span className="font-semibold text-text tabular-nums">
                  +<NumberFlow value={liveBonus} />
                </span>
                <span>· il baisse chaque seconde</span>
              </p>
            )
          )}
        </div>
        <TimerRing
          fraction={round.voteEndsAt ? fraction : 1 - Math.min(1, (now - start) / PREVIEW_MS)}
          label={round.voteEndsAt ? String(Math.ceil(left / 1000)) : "∞"}
          urgent={round.voteEndsAt !== null && left < 5000}
        />
      </div>

      <div className={`grid grid-cols-2 gap-3 ${cols}`}>
        {state.candidates.map((id, i) => {
          const person = personOf(id);
          const player = playerOfPerson(id);
          const selected = myVote === id;
          return (
            <motion.button
              key={id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.05 * i } }}
              whileHover={timeUp ? undefined : { y: -3 }}
              whileTap={timeUp ? undefined : { scale: 0.96 }}
              onClick={() => vote(id)}
              disabled={timeUp}
              aria-pressed={selected}
              className={`relative flex flex-col items-center gap-3 rounded-2xl border-2 p-5 transition-colors disabled:cursor-not-allowed ${
                selected ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-muted"
              }`}
            >
              <AnimatePresence>
                {selected && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-accent text-white"
                  >
                    <Check size={16} strokeWidth={3} />
                  </motion.span>
                )}
              </AnimatePresence>
              <Avatar person={person} size={76} />
              <span className="text-center leading-tight">
                <span className="block text-lg font-semibold">{person?.name ?? id}</span>
                {player && player.pseudo !== person?.name && <span className="block text-xs text-muted">{player.pseudo}</span>}
              </span>
            </motion.button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        {voted ? (
          <div className="flex items-center gap-3">
            <span>
              {voted.length}/{state.players.length} ont voté
            </span>
            <div className="flex -space-x-2">
              {state.players.map((p) => (
                <motion.span
                  key={p.id}
                  animate={voted.includes(p.id) ? { scale: [1, 1.25, 1], opacity: 1 } : { opacity: 0.35 }}
                  transition={{ duration: 0.35 }}
                  title={p.pseudo}
                >
                  <Avatar person={personOf(p.personId)} size={28} dim={!voted.includes(p.id)} />
                </motion.span>
              ))}
            </div>
          </div>
        ) : (
          <span>Les résultats tombent quand tout le monde a voté.</span>
        )}
        {myVote && !timeUp && <span>Tu peux changer d&apos;avis, mais le chrono repart de ton nouveau choix.</span>}
        {timeUp && <span className="font-semibold text-text">Temps écoulé !</span>}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
