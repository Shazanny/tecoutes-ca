"use client";

import type { RoomState } from "@/lib/types";
import { Avatar, PlayerName } from "./ui";

export function ranking(state: RoomState) {
  return state.players
    .map((p) => ({ player: p, score: state.scores.find((s) => s.playerId === p.id) ?? { points: 0, correct: 0 } }))
    .sort((a, b) => b.score.points - a.score.points || b.score.correct - a.score.correct);
}

export function Scoreboard({ state }: { state: RoomState }) {
  const rows = ranking(state);
  return (
    <section className="card space-y-2">
      <h2 className="font-semibold">Classement</h2>
      <ol className="space-y-1.5">
        {rows.map(({ player, score }, i) => {
          const person = state.presentPersons.find((p) => p.id === player.personId);
          return (
            <li key={player.id} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${player.id === state.me?.playerId ? "bg-surface-2" : ""}`}>
              <span className="w-5 text-right text-sm tabular-nums text-muted">{i + 1}</span>
              <Avatar person={person} size={30} />
              <PlayerName player={player} person={person} className="flex-1 text-sm" />
              <span className="font-semibold tabular-nums">{score.points}</span>
            </li>
          );
        })}
      </ol>
      <p className="pt-1 text-xs text-muted">Bonne réponse : 50 pts, + jusqu&apos;à 50 pts si peu de joueurs ont trouvé.</p>
    </section>
  );
}
