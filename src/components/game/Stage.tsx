"use client";

import NumberFlow from "@number-flow/react";
import { RotateCcw, Volume2, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { api, roomAction } from "@/lib/client";
import type { RoomState } from "@/lib/types";
import { ErrorText } from "../ui";
import type { AudioEngine } from "../useAudio";
import { Intro } from "./Intro";
import { Leaderboard } from "./Leaderboard";
import { Question } from "./Question";
import { Reveal } from "./Reveal";
import { screen, useServerNow } from "./shared";

type Phase = "intro" | "question" | "reveal" | "leaderboard";

/** Une manche, de l'annonce au classement, synchronisée entre tous les PC. */
export function Stage({
  state,
  audio,
  serverNow,
  refresh,
}: {
  state: RoomState;
  audio: AudioEngine;
  serverNow: () => number;
  refresh: () => void;
}) {
  const me = state.me!;
  const round = state.round;
  const now = useServerNow(serverNow);
  const [error, setError] = useState("");
  const [audioNote, setAudioNote] = useState({ trackId: "", text: "" });
  const shouldPlay = state.settings.audioMode === "all" || me.isHost;
  const { playAt, stop, fadeOut } = audio;
  const trackId = round?.trackId;

  const phase: Phase | null = !round
    ? null
    : round.status === "voting"
      ? round.startsAt && now < round.startsAt
        ? "intro"
        : "question"
      : round.status === "revealed"
        ? "reveal"
        : "leaderboard";

  // Lien d'extrait demandé juste avant de jouer (les liens Deezer expirent).
  useEffect(() => {
    if (!trackId || !shouldPlay) {
      stop();
      return;
    }
    let cancelled = false;
    api<{ trackId: string; url: string | null; startsAt: number | null }>(`/api/rooms/${state.code}/preview`, { code: state.code })
      .then((r) => {
        if (cancelled || r.trackId !== trackId) return;
        if (!r.url) setAudioNote({ trackId, text: "Extrait indisponible pour ce morceau." });
        else playAt(r.url, r.startsAt ?? serverNow(), serverNow);
      })
      .catch(() => !cancelled && setAudioNote({ trackId, text: "Impossible de charger l'extrait." }));
    return () => {
      cancelled = true;
    };
  }, [trackId, shouldPlay, state.code, playAt, stop, serverNow]);

  useEffect(() => () => stop(), [stop]);

  // Au classement, la musique s'éteint doucement.
  useEffect(() => {
    if (phase === "leaderboard") fadeOut(1500);
  }, [phase, fadeOut]);

  // Rafraîchit l'état pile à la fin du vote / de la phase (enchaînement automatique).
  const deadline = round ? (round.status === "voting" ? round.voteEndsAt : round.phaseEndsAt) : null;
  useEffect(() => {
    if (!deadline) return;
    const t = setTimeout(refresh, Math.max(0, deadline - serverNow()) + 400);
    return () => clearTimeout(t);
  }, [deadline, refresh, serverNow]);

  if (!round || !phase) return <p className="text-center text-muted">Chargement de la manche…</p>;

  const next = me.isHost
    ? async () => {
        setError("");
        try {
          await roomAction(state.code, "next");
          refresh();
        } catch (e) {
          setError((e as Error).message);
        }
      }
    : undefined;

  const myScore = state.scores.find((s) => s.playerId === me.playerId);
  const shownScore = (myScore?.points ?? 0) - (phase === "reveal" ? (myScore?.roundPoints ?? 0) : 0);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      {/* Bandeau : progression de la partie, mon score, son */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5" aria-label={`Manche ${round.index + 1} sur ${round.total}`}>
          {Array.from({ length: round.total }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i < round.index ? "w-3 bg-accent/60" : i === round.index ? "w-6 bg-accent" : "w-3 bg-surface-2"}`}
            />
          ))}
        </div>
        <div className="flex items-center gap-3">
          {shouldPlay && (
            <span className="flex items-center gap-1.5">
              <button className="text-muted hover:text-text" onClick={() => audio.setMuted(!audio.muted)} title={audio.muted ? "Remettre le son" : "Couper le son"}>
                {audio.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.volume}
                onChange={(e) => audio.setVolume(Number(e.target.value))}
                aria-label="Volume"
                className="w-20 accent-[var(--color-accent)]"
              />
              {phase === "question" && (
                <button className="text-muted hover:text-text" onClick={audio.replay} title="Réécouter depuis le début (sur ce PC seulement)">
                  <RotateCcw size={16} />
                </button>
              )}
            </span>
          )}
          <span className="rounded-full border border-line bg-surface px-3 py-1 text-sm font-semibold tabular-nums">
            <NumberFlow value={shownScore} /> pts
          </span>
        </div>
      </div>

      {shouldPlay && audio.blocked && phase !== "leaderboard" && (
        <button className="btn btn-primary w-full" onClick={() => audio.resume(round.startsAt, serverNow)}>
          Le navigateur a bloqué le son : cliquer pour l&apos;activer
        </button>
      )}
      {audioNote.trackId === trackId && audioNote.text && <p className="text-center text-xs text-muted">{audioNote.text}</p>}

      <AnimatePresence mode="wait">
        <motion.section key={`${round.trackId}:${phase}`} {...screen} className="card p-5 sm:p-8">
          {phase === "intro" && <Intro round={round} now={now} />}
          {phase === "question" && <Question state={state} round={round} now={now} playing={shouldPlay} />}
          {phase === "reveal" && <Reveal state={state} round={round} now={now} onNext={next} />}
          {phase === "leaderboard" && <Leaderboard state={state} round={round} now={now} onNext={next} />}
        </motion.section>
      </AnimatePresence>

      {me.isHost && phase === "question" && (
        <button className="mx-auto block text-sm text-muted underline-offset-2 hover:text-text hover:underline" onClick={next}>
          Révéler maintenant
        </button>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
