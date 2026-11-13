"use client";

import NumberFlow from "@number-flow/react";
import { Check, X, Zap } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { pickCallout } from "@/lib/callouts";
import { BASE_POINTS, NO_VOTE, OWNER_PENALTY } from "@/lib/scoring";
import { TIMING, type RoomState, type RoundView } from "@/lib/types";
import { Avatar, Cover } from "../ui";
import { ArcadeCallout, CALLOUT_HOLD_MS, CALLOUT_SHOW_AT_MS } from "./ArcadeCallout";
import { LyricsCard, type LyricsState } from "./Lyrics";
import { fireConfetti, formatSeconds, PhaseFooter } from "./shared";
import { RateButtons, RatingSummary } from "./Rating";

/** Écart entre deux lignes de votes qui arrivent (en secondes). */
const ROW_STEP = 0.2;

/** Révélation : la pochette, à qui c'était, la répartition des votes, ton résultat. */
export function Reveal({
  state,
  round,
  now,
  onNext,
  lyrics = "off",
  coverMode = false,
}: {
  state: RoomState;
  round: RoundView;
  now: number;
  onNext?: () => void;
  /** Mode difficile : l'extrait des paroles, avec les mots cachés enfin visibles. */
  lyrics?: LyricsState;
  /** Mode pochette : la pochette, en grand, se défloute. */
  coverMode?: boolean;
}) {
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
    const t1 = setTimeout(() => setShownPoints(mine?.points ?? 0), (resultAt + 0.1) * 1000);
    const t2 = setTimeout(() => correct && fireConfetti("small"), resultAt * 1000);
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

  const startedAt = round.phaseEndsAt ? round.phaseEndsAt - TIMING.reveal : null;
  // Annonce style arcade (« OBVIOUS », « MASTERCLASS »…) selon les votes : calculée une fois par révélation.
  const [callout] = useState(() => pickCallout(r, state.players, me.playerId, (id) => personOf(id)?.name ?? id));

  // Déroulé (en secondes) : le morceau et son propriétaire, l'annonce qui se pose en badge, puis les
  // votes ligne par ligne, et enfin ton résultat.
  const votesAt = callout ? (CALLOUT_SHOW_AT_MS + CALLOUT_HOLD_MS) / 1000 + 0.1 : 1.2;
  const hasNoVoteRow = state.players.some((p) => !r.votes.some((v) => v.playerId === p.id && v.personId !== NO_VOTE));
  const voteRows = state.candidates.length + (hasNoVoteRow ? 1 : 0);
  const resultAt = votesAt + voteRows * ROW_STEP + 0.3;

  return (
    <div className="space-y-7">
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
        {coverMode ? (
          // Mode pochette : celle qu'on devinait floue, en grand, qui devient nette.
          <motion.div
            className="overflow-hidden rounded-lg"
            initial={{ filter: "blur(18px)", scale: 1.08 }}
            animate={{ filter: "blur(0px)", scale: 1 }}
            transition={{ duration: 1.6, ease: "easeOut" }}
          >
            <Cover src={r.cover} size={200} />
          </motion.div>
        ) : (
          <motion.div
            initial={{ rotateY: 90, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            style={{ perspective: 800 }}
          >
            <Cover src={r.cover} size={150} />
          </motion.div>
        )}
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
          {r.genre && (
            <motion.span
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.7 }}
              className="inline-block rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-muted"
            >
              {r.genre}
            </motion.span>
          )}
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

      {lyrics !== "off" && lyrics !== "loading" && lyrics.revealed && lyrics.lines && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mx-auto w-full max-w-xl">
          <LyricsCard view={lyrics} compact />
        </motion.div>
      )}

      {callout && <ArcadeCallout callout={callout} />}

      <VoteChart state={state} reveal={r} startAt={votesAt} />

      {mine ? (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: resultAt, type: "spring", stiffness: 220, damping: 18 }}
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
          transition={{ delay: resultAt + 0.4 }}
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
          transition={{ delay: resultAt + 0.2, type: "spring", stiffness: 260, damping: 18 }}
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

      <div className="flex flex-col items-center gap-2">
        <RatingSummary state={state} reveal={r} delay={resultAt + 0.5} />
        <span className="flex items-center gap-2 text-xs text-muted">
          Ton avis sur ce son <RateButtons state={state} round={round} size="sm" />
        </span>
      </div>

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

/**
 * Répartition des votes en barres horizontales : une ligne par personne, et dans sa barre
 * les photos de ceux qui ont voté pour elle, avec leur nom en dessous.
 */
function VoteChart({ state, reveal, startAt }: { state: RoomState; reveal: NonNullable<RoundView["reveal"]>; startAt: number }) {
  const me = state.me!;
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === id);
  const nameOf = (playerId: string) => {
    if (playerId === me.playerId) return "Toi";
    return state.players.find((p) => p.id === playerId)?.pseudo ?? "?";
  };
  const voterBubble = (playerId: string) => ({
    playerId,
    person: personOf(state.players.find((p) => p.id === playerId)?.personId ?? ""),
    name: nameOf(playerId),
  });

  const rows = state.candidates.map((id) => ({
    id,
    owner: reveal.owners.includes(id),
    voters: reveal.votes.filter((v) => v.personId === id).map((v) => voterBubble(v.playerId)),
  }));
  // Largeur proportionnelle au nombre de joueurs : 2 votes sur 6 = un tiers, toute la largeur = tout le monde.
  const total = Math.max(1, state.players.length);
  // Ceux qui n'ont pas voté (y compris un propriétaire qui n'a rien choisi).
  const noVote = state.players
    .filter((p) => !reveal.votes.some((v) => v.playerId === p.id && v.personId !== NO_VOTE))
    .map((p) => voterBubble(p.id));

  return (
    <div className="mx-auto w-full max-w-xl space-y-2.5">
      {rows.map((row, i) => (
        <motion.div
          key={row.id}
          className="flex items-center gap-3"
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: startAt + i * ROW_STEP, type: "spring", stiffness: 380, damping: 24 }}
        >
          <div className="flex w-14 shrink-0 flex-col items-center gap-0.5 sm:w-16">
            <Avatar person={personOf(row.id)} size={36} dim={!row.owner} />
            <span className={`w-full truncate text-center text-xs ${row.owner ? "font-semibold text-text" : "text-muted"}`}>
              {personOf(row.id)?.name ?? row.id}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <motion.div
              initial={{ width: "0%" }}
              animate={{ width: `${(row.voters.length / total) * 100}%` }}
              transition={{ delay: startAt + i * ROW_STEP + 0.1, type: "spring", stiffness: 140, damping: 20 }}
              className={`flex min-h-14 min-w-fit flex-wrap items-center gap-1.5 rounded-lg px-1.5 py-1 ${
                row.owner ? "bg-accent" : "bg-surface-2"
              } ${row.voters.length === 0 ? "!min-w-1 !px-0" : ""}`}
            >
              {row.voters.map((v, k) => (
                <VoterBubble key={v.playerId} voter={v} onAccent={row.owner} delay={startAt + i * ROW_STEP + 0.25 + k * 0.08} />
              ))}
            </motion.div>
          </div>
          {/* Le ✓ flotte à droite du chiffre : les chiffres restent alignés d'une ligne à l'autre. */}
          <span className="relative mr-4 w-6 shrink-0 text-center text-lg font-bold tabular-nums">
            {row.voters.length}
            {row.owner && (
              <Check size={14} strokeWidth={3} className="absolute left-full top-1/2 ml-0.5 -translate-y-1/2 text-accent-hover" />
            )}
          </span>
        </motion.div>
      ))}
      {noVote.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: startAt + rows.length * ROW_STEP, type: "spring", stiffness: 380, damping: 24 }}
          className="flex items-center gap-3 pt-1"
        >
          <span className="w-14 shrink-0 text-center text-xs italic text-muted sm:w-16">Pas voté</span>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5 opacity-60">
            {noVote.map((v) => (
              <VoterBubble key={v.playerId} voter={v} onAccent={false} delay={startAt + rows.length * ROW_STEP + 0.15} />
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}

/** Photo d'un votant, son nom en dessous. */
function VoterBubble({
  voter,
  onAccent,
  delay,
}: {
  voter: { person?: RoomState["presentPersons"][number]; name: string };
  onAccent: boolean;
  delay: number;
}) {
  return (
    <motion.span
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ delay, type: "spring", stiffness: 340, damping: 18 }}
      className="flex w-14 flex-col items-center gap-0.5"
    >
      <Avatar person={voter.person} size={32} />
      <span className={`w-full truncate text-center text-[10px] leading-tight ${onAccent ? "text-white" : "text-muted"}`}>{voter.name}</span>
    </motion.span>
  );
}
