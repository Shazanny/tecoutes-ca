"use client";

import NumberFlow from "@number-flow/react";
import { Check, X, Zap } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { BASE_POINTS, NO_VOTE, OWNER_PENALTY } from "@/lib/scoring";
import { TIMING, type RoomState, type RoundView } from "@/lib/types";
import { Avatar, Cover } from "../ui";
import { fireConfetti, formatSeconds, PhaseFooter } from "./shared";

/** Révélation : la pochette, à qui c'était, la répartition des votes et ton résultat. */
export function Reveal({ state, round, now, onNext }: { state: RoomState; round: RoundView; now: number; onNext?: () => void }) {
  const r = round.reveal!;
  const me = state.me!;
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === id);
  const mine = r.votes.find((v) => v.playerId === me.playerId);
  // Bonne réponse (même avec le malus du propriétaire), et bilan positif ou non.
  const rightAnswer = mine ? r.owners.includes(mine.personId) : false;
  const penalized = (mine?.penalty ?? 0) > 0;
  const correct = (mine?.points ?? 0) > 0;
  // Les propriétaires qui n'ont pas reconnu leur propre morceau.
  const missed = r.votes.filter((v) => v.penalty > 0 && v.playerId !== me.playerId);
  const missedNames = missed.map((v) => state.players.find((p) => p.id === v.playerId)?.pseudo ?? "?");
  const [shownPoints, setShownPoints] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setShownPoints(mine?.points ?? 0), 1500);
    const t2 = setTimeout(() => correct && fireConfetti("small"), 1400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // Une seule fois par révélation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Le plus rapide parmi les bonnes réponses.
  const fastest = r.votes.filter((v) => r.owners.includes(v.personId)).sort((a, b) => a.ms - b.ms)[0];
  const fastestPlayer = fastest && state.players.find((p) => p.id === fastest.playerId);

  const counts = state.candidates.map((id) => ({ id, count: r.votes.filter((v) => v.personId === id).length }));
  const max = Math.max(1, ...counts.map((c) => c.count));
  const startedAt = round.phaseEndsAt ? round.phaseEndsAt - TIMING.reveal : null;

  return (
    <div className="space-y-7">
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
        <motion.div
          initial={{ rotateY: 90, opacity: 0 }}
          animate={{ rotateY: 0, opacity: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          style={{ perspective: 800 }}
        >
          <Cover src={r.cover} size={150} />
        </motion.div>
        <div className="min-w-0 space-y-1">
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="text-xs uppercase tracking-widest text-muted">
            C&apos;était
          </motion.p>
          <motion.h2 initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 }} className="text-3xl font-bold leading-tight">
            {r.title}
          </motion.h2>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 }} className="text-lg text-muted">
            {r.artist}
          </motion.p>
        </div>
      </div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="space-y-3 text-center">
        <p className="text-sm text-muted">Dans la bibliothèque de</p>
        <div className="flex flex-wrap justify-center gap-3">
          {r.owners.map((id, i) => (
            <motion.span
              key={id}
              initial={{ scale: 0, rotate: -10 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 16, delay: 0.9 + i * 0.15 }}
              className="flex items-center gap-3 rounded-full border-2 border-accent bg-accent-soft py-1.5 pl-1.5 pr-5"
            >
              <Avatar person={personOf(id)} size={48} />
              <span className="text-xl font-bold">{personOf(id)?.name ?? id}</span>
            </motion.span>
          ))}
        </div>
      </motion.div>

      {/* Répartition des votes */}
      <div className="flex items-end justify-center gap-3 sm:gap-5" style={{ height: 150 }}>
        {counts.map(({ id, count }, i) => {
          const owner = r.owners.includes(id);
          return (
            <div key={id} className="flex w-14 flex-col items-center gap-1.5 sm:w-16">
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 + i * 0.05 }} className="text-sm font-semibold tabular-nums">
                {count}
              </motion.span>
              <motion.div
                initial={{ height: 4 }}
                animate={{ height: 4 + (count / max) * 80 }}
                transition={{ delay: 1.1 + i * 0.05, type: "spring", stiffness: 120, damping: 16 }}
                className={`flex w-full items-start justify-center rounded-t-md pt-1 ${owner ? "bg-accent" : "bg-surface-2"}`}
              >
                {owner && count > 0 && <Check size={14} strokeWidth={3} className="text-white" />}
              </motion.div>
              <Avatar person={personOf(id)} size={32} dim={!owner} />
            </div>
          );
        })}
      </div>

      {mine ? (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 1.4, type: "spring", stiffness: 220, damping: 18 }}
          className={`flex flex-col items-center gap-1 rounded-xl px-4 py-3 ${
            correct ? "bg-good/15 text-good" : penalized ? "border border-accent/60 bg-accent-soft text-text" : "bg-surface-2 text-muted"
          }`}
        >
          <span className="flex items-center justify-center gap-3 text-center text-lg font-bold">
            {correct ? <Check size={22} strokeWidth={3} className="shrink-0" /> : <X size={22} strokeWidth={3} className="shrink-0" />}
            <span>
              {penalized ? (rightAnswer ? "Bien vu, mais c'est aussi ton morceau !" : "C'était ton morceau !") : rightAnswer ? "Bien vu !" : "Raté,"}{" "}
              {mine.points > 0 && "+"}
              <NumberFlow value={shownPoints} /> point{Math.abs(mine.points) > 1 ? "s" : ""}
            </span>
          </span>
          {(rightAnswer || penalized) && (
            <span className="text-center text-xs font-medium text-muted">
              {[
                rightAnswer && `${BASE_POINTS} bonne réponse`,
                rightAnswer && `+${mine.difficulty} difficulté`,
                rightAnswer && `+${mine.speed} rapidité (${formatSeconds(mine.ms)})`,
                penalized && `−${mine.penalty} ${mine.personId === NO_VOTE ? "pas de vote sur ton propre morceau" : "tu n'as pas voté pour toi"}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
        </motion.div>
      ) : (
        <p className="text-center text-muted">Tu n&apos;as pas voté pour ce morceau.</p>
      )}

      {missed.length > 0 && (
        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.8 }}
          className="text-center text-sm text-muted"
        >
          Aïe : <span className="font-semibold text-text">{missedNames.join(", ").replace(/, ([^,]*)$/, " et $1")}</span>{" "}
          {missed.length > 1 ? "n'ont pas reconnu leur" : "n'a pas reconnu son"} propre morceau,{" "}
          <span className="font-semibold text-accent-hover">−{OWNER_PENALTY}</span>
        </motion.p>
      )}

      {fastestPlayer && state.players.length > 1 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 1.6, type: "spring", stiffness: 260, damping: 18 }}
          className="mx-auto flex w-fit items-center gap-2 rounded-full border border-line bg-surface-2 py-1 pl-1 pr-4 text-sm"
        >
          <Avatar person={personOf(fastestPlayer.personId)} size={28} />
          <Zap size={15} className="text-accent" />
          <span>
            {fastest.playerId === me.playerId ? (
              <span className="font-semibold">Tu as été le plus rapide</span>
            ) : (
              <>
                Le plus rapide : <span className="font-semibold">{fastestPlayer.pseudo}</span>
              </>
            )}{" "}
            <span className="text-muted">en {formatSeconds(fastest.ms)}</span>
          </span>
        </motion.div>
      )}

      <PhaseFooter
        now={now}
        endsAt={round.phaseEndsAt}
        startedAt={startedAt}
        label={round.isLast ? "Podium" : "Classement"}
        hostLabel={round.isLast ? "Voir le podium" : "Voir le classement"}
        onHost={onNext}
      />
    </div>
  );
}
