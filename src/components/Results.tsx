"use client";

import Link from "next/link";
import { useState } from "react";
import { roomAction } from "@/lib/client";
import type { RoomState } from "@/lib/types";
import { ranking } from "./Scoreboard";
import { Avatar, Cover, ErrorText, PlayerName } from "./ui";

export function Results({ state, refresh }: { state: RoomState; refresh: () => void }) {
  const rows = ranking(state);
  const [error, setError] = useState("");
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === id);
  const totalPlayers = state.players.length;

  return (
    <div className="space-y-5">
      <section className="card space-y-4">
        <h1 className="text-2xl font-bold">Classement final</h1>
        <ol className="space-y-2">
          {rows.map(({ player, score }, i) => {
            const person = personOf(player.personId);
            return (
              <li
                key={player.id}
                className={`flex items-center gap-3 rounded-xl border p-3 ${i === 0 ? "border-accent bg-accent-soft" : "border-line bg-surface-2"}`}
              >
                <span className={`w-7 text-center text-lg font-bold tabular-nums ${i === 0 ? "text-accent" : "text-muted"}`}>{i + 1}</span>
                <Avatar person={person} size={i === 0 ? 56 : 44} />
                <PlayerName player={player} person={person} className="flex-1" />
                <span className="text-right">
                  <span className="block text-lg font-bold tabular-nums">{score.points} pts</span>
                  <span className="block text-xs text-muted">
                    {score.correct} bonne{score.correct > 1 ? "s" : ""} réponse{score.correct > 1 ? "s" : ""}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col gap-2 sm:flex-row">
          {state.me?.isHost && (
            <button
              className="btn btn-primary flex-1"
              onClick={() =>
                roomAction(state.code, "restart")
                  .then(refresh)
                  .catch((e: Error) => setError(e.message))
              }
            >
              Rejouer avec les mêmes joueurs
            </button>
          )}
          <Link href="/" className="btn btn-ghost flex-1">
            Retour à l&apos;accueil
          </Link>
        </div>
        <ErrorText>{error}</ErrorText>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Les morceaux de chacun</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {state.recap?.map((r) => {
            const person = personOf(r.personId);
            return (
              <div key={r.personId} className="card space-y-3">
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
                        <span className="block truncate text-xs text-muted">{t.artist}</span>
                      </span>
                      <span className="text-xs text-muted" title={t.foundBy.map((id) => state.players.find((p) => p.id === id)?.pseudo).join(", ")}>
                        trouvé {t.foundBy.length}/{totalPlayers}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
