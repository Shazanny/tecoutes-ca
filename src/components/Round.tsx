"use client";

import { useEffect, useState } from "react";
import { api, roomAction } from "@/lib/client";
import type { PublicPerson, RoomState } from "@/lib/types";
import { Scoreboard } from "./Scoreboard";
import { Avatar, Cover, ErrorText, PlayerName } from "./ui";
import type { AudioEngine } from "./useAudio";

const PREVIEW_SECONDS = 30;

export function Round({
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
  const [error, setError] = useState("");
  const [audioNote, setAudioNote] = useState("");
  const [pendingVote, setPendingVote] = useState<string | null>(null);
  const [now, setNow] = useState(() => serverNow());
  const shouldPlay = state.settings.audioMode === "all" || me.isHost;
  const trackId = round?.trackId;
  const { playAt, stop } = audio;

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
        if (!r.url) setAudioNote("Extrait indisponible pour ce morceau.");
        else playAt(r.url, r.startsAt ?? serverNow(), serverNow);
      })
      .catch(() => !cancelled && setAudioNote("Impossible de charger l'extrait."));
    return () => {
      cancelled = true;
    };
  }, [trackId, shouldPlay, state.code, playAt, stop, serverNow]);

  useEffect(() => () => stop(), [stop]);

  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(t);
  }, [serverNow]);

  if (!round) {
    return <p className="text-center text-muted">Chargement du morceau…</p>;
  }

  const personOf = (id: string) => state.presentPersons.find((p) => p.id === id);
  const playerOfPerson = (id: string) => state.players.find((p) => p.personId === id);
  const playerById = (id: string) => state.players.find((p) => p.id === id);
  const revealed = round.status === "revealed";
  const myVote = pendingVote ?? round.myVote;
  const elapsed = round.startsAt ? (now - round.startsAt) / 1000 : 0;

  const vote = async (personId: string) => {
    if (revealed) return;
    setPendingVote(personId);
    setError("");
    try {
      await roomAction(state.code, "vote", { trackId: round.trackId, personId });
      refresh();
    } catch (e) {
      setPendingVote(null);
      setError((e as Error).message);
    }
  };

  const hostAction = async (action: "reveal" | "next") => {
    setError("");
    try {
      await roomAction(state.code, action);
      refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <div className="space-y-5">
        <section className="card space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">
              Morceau {round.index + 1} <span className="text-muted">/ {round.total}</span>
            </span>
            <AudioControls audio={audio} active={shouldPlay} />
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${Math.min(100, Math.max(0, (elapsed / PREVIEW_SECONDS) * 100))}%` }} />
          </div>
          <p className="text-xs text-muted">
            {!shouldPlay
              ? "Le son est joué sur le PC de l'hôte."
              : elapsed < 0
                ? `Ça commence dans ${Math.ceil(-elapsed)}…`
                : elapsed < PREVIEW_SECONDS
                  ? "Écoute bien…"
                  : "Extrait terminé."}
            {audioNote && ` ${audioNote}`}
          </p>
          {shouldPlay && audio.blocked && (
            <button className="btn btn-primary w-full" onClick={() => audio.resume(round.startsAt, serverNow)}>
              Le navigateur a bloqué le son : cliquer pour l&apos;activer
            </button>
          )}
        </section>

        {!revealed ? (
          <section className="card space-y-4">
            <h2 className="text-xl font-bold">À qui est ce morceau ?</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {state.candidates.map((id) => {
                const person = personOf(id);
                const player = playerOfPerson(id);
                const selected = myVote === id;
                return (
                  <button
                    key={id}
                    onClick={() => vote(id)}
                    aria-pressed={selected}
                    className={`flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors ${selected ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-muted"}`}
                  >
                    <Avatar person={person} size={64} />
                    <span className="text-center leading-tight">
                      <span className="block font-semibold">{person?.name ?? id}</span>
                      {player && player.pseudo !== person?.name && <span className="block text-xs text-muted">{player.pseudo}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <VoteProgress state={state} />
            {myVote && <p className="text-sm text-muted">Tu peux changer ton vote jusqu&apos;aux résultats.</p>}
            {me.isHost && (
              <button className="btn btn-ghost" onClick={() => hostAction("reveal")}>
                Révéler maintenant
              </button>
            )}
          </section>
        ) : (
          <RevealCard state={state} personOf={personOf} playerById={playerById} onNext={me.isHost ? () => hostAction("next") : undefined} />
        )}
        <ErrorText>{error}</ErrorText>
      </div>

      <aside>
        <Scoreboard state={state} />
      </aside>
    </div>
  );
}

function VoteProgress({ state }: { state: RoomState }) {
  const voted = state.round?.votedPlayerIds;
  if (!voted) return <p className="text-sm text-muted">Les résultats tombent quand tout le monde a voté.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>
        {voted.length}/{state.players.length} ont voté
      </span>
      <span className="flex -space-x-1.5">
        {state.players.map((p) => (
          <span key={p.id} title={p.pseudo}>
            <Avatar person={state.presentPersons.find((x) => x.id === p.personId)} size={24} dim={!voted.includes(p.id)} />
          </span>
        ))}
      </span>
    </div>
  );
}

function RevealCard({
  state,
  personOf,
  playerById,
  onNext,
}: {
  state: RoomState;
  personOf: (id: string) => PublicPerson | undefined;
  playerById: (id: string) => RoomState["players"][number] | undefined;
  onNext?: () => void;
}) {
  const round = state.round!;
  const r = round.reveal!;
  const myResult = r.votes.find((v) => v.playerId === state.me?.playerId);
  const last = round.index + 1 >= round.total;
  return (
    <section className="card space-y-5">
      <div className="flex gap-4">
        <Cover src={r.cover} size={112} />
        <div className="min-w-0 space-y-1">
          <p className="text-xs uppercase tracking-wide text-muted">C&apos;était</p>
          <h2 className="text-2xl font-bold leading-tight">{r.title}</h2>
          <p className="text-muted">{r.artist}</p>
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm text-muted">Dans la bibliothèque de</p>
        <div className="flex flex-wrap gap-3">
          {r.owners.map((id) => (
            <span key={id} className="flex items-center gap-2 rounded-full border border-accent bg-accent-soft py-1 pl-1 pr-3">
              <Avatar person={personOf(id)} size={32} />
              <span className="font-semibold">{personOf(id)?.name ?? id}</span>
            </span>
          ))}
        </div>
      </div>

      {myResult && (
        <p className={`rounded-lg px-3 py-2 font-semibold ${myResult.points > 0 ? "bg-good/15 text-good" : "bg-surface-2 text-muted"}`}>
          {myResult.points > 0 ? `Bien vu ! +${myResult.points} points` : "Raté, 0 point"}
        </p>
      )}

      <ul className="divide-y divide-line">
        {r.votes.map((v) => {
          const player = playerById(v.playerId);
          if (!player) return null;
          const ok = v.points > 0;
          return (
            <li key={v.playerId} className="flex items-center gap-3 py-2 text-sm">
              <Avatar person={personOf(player.personId)} size={28} />
              <PlayerName player={player} person={personOf(player.personId)} className="flex-1" />
              <span className="text-muted">a voté</span>
              <Avatar person={personOf(v.personId)} size={24} />
              <span className="w-20 truncate">{personOf(v.personId)?.name}</span>
              <span className={`w-14 text-right font-semibold tabular-nums ${ok ? "text-good" : "text-muted"}`}>{ok ? `+${v.points}` : "0"}</span>
            </li>
          );
        })}
        {r.votes.length === 0 && <li className="py-2 text-sm text-muted">Personne n&apos;a voté.</li>}
      </ul>

      {onNext ? (
        <button className="btn btn-primary w-full py-3" onClick={onNext}>
          {last ? "Voir le classement final" : "Morceau suivant"}
        </button>
      ) : (
        <p className="text-center text-sm text-muted">En attente de l&apos;hôte pour la suite…</p>
      )}
    </section>
  );
}

function AudioControls({ audio, active }: { audio: AudioEngine; active: boolean }) {
  if (!active) return null;
  return (
    <span className="flex items-center gap-2">
      <button className="text-xs text-muted hover:text-text" onClick={() => audio.setMuted(!audio.muted)}>
        {audio.muted ? "Son coupé" : "Couper"}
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
      <button className="text-xs text-muted hover:text-text" onClick={audio.replay} title="Réécouter depuis le début (sur ce PC seulement)">
        Réécouter
      </button>
    </span>
  );
}
