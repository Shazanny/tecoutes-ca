"use client";

import NumberFlow from "@number-flow/react";
import { Check, Image as ImageIcon, Quote, Zap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { roomAction } from "@/lib/client";
import { OWNER_PENALTY, speedBonus } from "@/lib/scoring";
import { PREVIEW_MS, speedWindowMs, VOTE_RULES, type RoomState, type RoundView } from "@/lib/types";
import { Avatar, ErrorText } from "../ui";
import { BlurredCoverCard, type CoverState } from "./BlurredCover";
import { LyricsCard, type LyricsState } from "./Lyrics";
import { Equalizer, formatSeconds, TimerRing } from "./shared";
import { RateButtons } from "./Rating";

/** Phase de vote : le minuteur tourne, chacun choisit à qui appartient le morceau. */
export function Question({
  state,
  round,
  now,
  playing,
  lyrics = "off",
  cover = "off",
}: {
  state: RoomState;
  round: RoundView;
  now: number;
  playing: boolean;
  /** Mode difficile : les paroles à la place du son. */
  lyrics?: LyricsState;
  /** Mode pochette : la pochette floue à la place du son. */
  cover?: CoverState;
}) {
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
  const timeUp = round.voteEndsAt !== null && left <= 0;
  // Fenêtre d'origine : le chrono raccourci par les votes ne change pas le bonus de rapidité.
  const windowMs = speedWindowMs(state.settings);
  const fraction = left / windowMs;
  // Dernières secondes : un vote déjà fait ne peut plus changer.
  const locked = Boolean(myVote) && round.voteEndsAt !== null && left <= VOTE_RULES.lockLast && !timeUp;

  // Le chrono vient d'être raccourci par un vote : on affiche « −10 s » à côté.
  const [prevEnd, setPrevEnd] = useState(round.voteEndsAt);
  const [cut, setCut] = useState<{ ms: number; at: number } | null>(null);
  if (round.voteEndsAt !== prevEnd) {
    if (prevEnd !== null && round.voteEndsAt !== null && round.voteEndsAt < prevEnd) setCut({ ms: prevEnd - round.voteEndsAt, at: round.voteEndsAt });
    setPrevEnd(round.voteEndsAt);
  }
  const myMs = clickMs ?? round.myVoteMs;
  const liveBonus = speedBonus(now - start, windowMs);

  const vote = async (personId: string) => {
    if (timeUp || locked || personId === myVote) return;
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

  // Mode difficile : on lit au lieu d'écouter, sauf si aucune parole n'a été trouvée (le son prend le relais).
  const reading = lyrics !== "off" && (lyrics === "loading" || lyrics.lines !== null);
  const voted = round.votedPlayerIds;
  // Un absent qui n'a pas voté n'est pas attendu : il ne compte pas dans « X/Y ont voté ».
  const expected = state.players.filter((p) => !p.absent || voted?.includes(p.id));
  const cols = state.candidates.length <= 4 ? "sm:grid-cols-2" : "sm:grid-cols-3";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            {cover !== "off" ? (
              <>
                <ImageIcon size={18} className="text-accent" />
                <span className="text-sm text-muted">{cover === "loading" ? "La pochette arrive…" : "Mode pochette : elle se précise au fil du chrono"}</span>
              </>
            ) : reading ? (
              <>
                <Quote size={18} className="text-accent" />
                <span className="text-sm text-muted">{lyrics === "loading" ? "Les paroles arrivent…" : "Mode difficile : lis bien…"}</span>
              </>
            ) : (
              <>
                <Equalizer playing={playing && now < start + PREVIEW_MS} />
                <span className="text-sm text-muted">
                  {lyrics !== "off" ? "Pas de paroles trouvées : écoute l'extrait" : playing ? "Écoute bien…" : "Le son passe chez l'hôte"}
                </span>
              </>
            )}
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
          <p className="text-xs text-muted">
            {round.voteEndsAt !== null && <>Chaque vote retire {VOTE_RULES.cutPerVote / 1000} s au chrono. </>}
            Si c&apos;est ton morceau, vote pour toi : sinon −{OWNER_PENALTY} points.
          </p>
        </div>
        <div className="relative shrink-0">
          <TimerRing
            fraction={round.voteEndsAt ? fraction : 1 - Math.min(1, (now - start) / PREVIEW_MS)}
            label={round.voteEndsAt ? String(Math.ceil(left / 1000)) : "∞"}
            urgent={round.voteEndsAt !== null && left < 5000}
          />
          <AnimatePresence>
            {cut && (
              <motion.span
                key={cut.at}
                initial={{ opacity: 0, y: 4, scale: 0.8 }}
                animate={{ opacity: [0, 1, 1, 0], y: -26, scale: 1 }}
                transition={{ duration: 1.8, times: [0, 0.15, 0.7, 1] }}
                className="pointer-events-none absolute inset-x-0 top-0 text-center text-sm font-bold text-accent-hover"
              >
                −{Math.round(cut.ms / 1000)} s
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {cover !== "off" && <BlurredCoverCard view={cover} />}
      {lyrics !== "off" && lyrics !== "loading" && <LyricsCard view={lyrics} />}
      {lyrics === "loading" && <div className="h-36 animate-pulse rounded-2xl border border-line bg-surface-2" aria-hidden />}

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
              whileHover={timeUp || locked ? undefined : { y: -3 }}
              whileTap={timeUp || locked ? undefined : { scale: 0.96 }}
              onClick={() => vote(id)}
              disabled={timeUp || (locked && !selected)}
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
              {voted.length}/{expected.length} ont voté
            </span>
            <div className="flex -space-x-2">
              {state.players.map((p) => (
                <motion.span
                  key={p.id}
                  animate={voted.includes(p.id) ? { scale: [1, 1.25, 1], opacity: 1 } : { opacity: p.absent ? 0.15 : 0.35 }}
                  transition={{ duration: 0.35 }}
                  title={p.absent && !voted.includes(p.id) ? `${p.pseudo} (absent, pas attendu)` : p.pseudo}
                >
                  <Avatar person={personOf(p.personId)} size={28} dim={!voted.includes(p.id)} />
                </motion.span>
              ))}
            </div>
          </div>
        ) : (
          <span>Les résultats tombent quand tous les joueurs connectés ont voté.</span>
        )}
        {myVote && !timeUp && !locked && <span>Tu peux changer d&apos;avis jusqu&apos;à 5 s de la fin (le chrono repart de ton nouveau choix).</span>}
        {locked && <span className="font-semibold text-text">Vote verrouillé</span>}
        {timeUp && <span className="font-semibold text-text">Temps écoulé !</span>}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 border-t border-line pt-4 text-sm text-muted">
        <span>Ce son, t&apos;en penses quoi ?</span>
        <RateButtons state={state} round={round} />
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
