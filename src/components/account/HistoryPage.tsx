"use client";

import { ChevronDown, History, Music, Trophy } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, forgetAccountSession, type AccountSession } from "@/lib/client";
import { styleOf } from "@/lib/styles";
import type { GameMode, HistoryGame, PublicPerson } from "@/lib/types";
import { Avatar, Cover, ErrorText, Panel } from "../ui";

const MODES: Record<GameMode, string> = { audio: "Classique", lyrics: "Paroles", cover: "Pochette floue" };
const when = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Mes dernières parties : podium, morceaux, chez qui ils ont été tirés, qui a trouvé. */
export function HistoryPage({ session }: { session: AccountSession }) {
  const [games, setGames] = useState<HistoryGame[] | null>(null);
  const [persons, setPersons] = useState<PublicPerson[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ games: HistoryGame[] }>("/api/accounts/me/history", { account: true })
      .then((r) => setGames(r.games))
      .catch((e: ApiError) => {
        if (e.status === 401) forgetAccountSession();
        else setError(e.message);
      });
    api<PublicPerson[]>("/api/persons").then(setPersons, () => {});
  }, [session.token]);

  const personOf = useMemo(() => new Map(persons.map((p) => [p.id, p])), [persons]);
  const nameOf = (id: string) => personOf.get(id)?.name ?? id;

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!games) return <p className="text-center text-muted">Chargement de l&apos;historique…</p>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Historique</h1>
        <p className="text-sm text-muted">Tes 50 dernières parties terminées, depuis la mise en place de l&apos;historique.</p>
      </div>
      {games.length === 0 ? (
        <p className="card text-center text-sm text-muted">Aucune partie pour l&apos;instant : termine une partie et elle apparaîtra ici.</p>
      ) : (
        <>
          <Summary games={games} me={session.id} />
          <div className="space-y-3">
            {games.map((g, i) => (
              <GameCard key={g.id} game={g} me={session.id} nameOf={nameOf} personOf={personOf} open={i === 0} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Ce que disent mes parties : victoires, et surtout les artistes tirés chez moi. */
function Summary({ games, me }: { games: HistoryGame[]; me: string }) {
  const { wins, mine, found, top } = useMemo(() => {
    let wins = 0;
    let mine = 0;
    let found = 0;
    const count = new Map<string, number>();
    for (const g of games) {
      if (g.players[0]?.personId === me && g.players[0].points > 0) wins++;
      for (const t of g.tracks) {
        if (t.drawnFor !== me) continue;
        mine++;
        if (t.foundBy.some((p) => p !== me)) found++;
        count.set(t.artist, (count.get(t.artist) ?? 0) + 1);
      }
    }
    return { wins, mine, found, top: [...count].sort((a, b) => b[1] - a[1]).slice(0, 8) };
  }, [games, me]);
  const max = Math.max(1, ...top.map(([, n]) => n));

  return (
    <Panel icon={<Trophy size={17} />} title="En résumé" hint={`Sur tes ${games.length} dernière${games.length > 1 ? "s" : ""} partie${games.length > 1 ? "s" : ""}.`}>
      <dl className="grid grid-cols-3 gap-2">
        <Tile label="Parties" value={String(games.length)} />
        <Tile label="Gagnées" value={String(wins)} />
        <Tile label="Tes sons trouvés" value={mine ? `${Math.round((found / mine) * 100)} %` : "—"} hint={`${found} sur ${mine}`} />
      </dl>
      {top.length > 0 && (
        <div className="space-y-2">
          <div>
            <h3 className="text-sm font-semibold">Les artistes tirés chez toi</h3>
            <p className="text-xs text-muted">Un artiste revient trop souvent ? Exclus-le de tes parties depuis la page Bibliothèque.</p>
          </div>
          <ol className="space-y-1.5">
            {top.map(([artist, n], i) => (
              <li key={artist} className="grid grid-cols-[minmax(6rem,11rem)_1fr_2.5rem] items-center gap-3 text-sm">
                <span className="truncate">{artist}</span>
                <span className="relative block h-3">
                  <motion.span
                    className="absolute inset-y-0 left-0 rounded-r bg-accent"
                    initial={{ width: 0 }}
                    animate={{ width: `${(n / max) * 100}%` }}
                    transition={{ delay: 0.05 * i, type: "spring", stiffness: 120, damping: 20 }}
                  />
                </span>
                <span className="text-right tabular-nums text-muted">{n}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Panel>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums leading-tight">{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}

function GameCard({
  game,
  me,
  nameOf,
  personOf,
  open,
}: {
  game: HistoryGame;
  me: string;
  nameOf: (id: string) => string;
  personOf: Map<string, PublicPerson>;
  open: boolean;
}) {
  const rank = game.players.findIndex((p) => p.personId === me);
  const tags = [MODES[game.mode], ...game.styles.map((s) => styleOf(s).label)];
  return (
    <details open={open} className="group overflow-hidden rounded-xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-3 bg-surface-2/50 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <History size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold first-letter:uppercase">{when(game.finishedAt)}</span>
          <span className="block text-xs text-muted">
            {tags.join(" · ")} · {game.tracks.length} morceaux · salon {game.code}
          </span>
        </span>
        {rank >= 0 && (
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${rank === 0 ? "bg-accent text-white" : "bg-surface-2 text-muted"}`}>
            {rank === 0 ? "1er" : `${rank + 1}e`}
          </span>
        )}
        <ChevronDown size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-4 p-4 sm:p-5">
        <ol className="flex flex-wrap gap-2">
          {game.players.map((p, i) => (
            <li key={p.personId} className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm ${p.personId === me ? "border-accent" : "border-line"} bg-surface-2`}>
              <Avatar person={personOf.get(p.personId)} size={26} />
              <span className="font-semibold">
                {i + 1}. {p.pseudo}
              </span>
              <span className="tabular-nums text-muted">
                {p.points} pts · {p.correct}/{game.tracks.length}
              </span>
            </li>
          ))}
        </ol>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {game.tracks.map((t, i) => {
            const mine = t.drawnFor === me;
            return (
              <li key={`${t.title}|${i}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                {t.cover ? (
                  <Cover src={t.cover} size={44} />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
                    <Music size={16} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{t.title}</span>
                  <span className="block truncate text-xs text-muted">
                    {t.artist}
                    {t.genre ? ` · ${t.genre}` : ""}
                  </span>
                </span>
                <span className="hidden shrink-0 text-right text-xs sm:block">
                  <span className={`block ${mine ? "font-semibold text-accent-hover" : "text-text"}`}>
                    Chez {t.owners.map(nameOf).join(", ")}
                  </span>
                  <span className="block text-muted">
                    {t.foundBy.length ? `Trouvé par ${t.foundBy.map(nameOf).join(", ")}` : "Personne n'a trouvé"}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
