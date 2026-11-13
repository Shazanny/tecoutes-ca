"use client";

import { BarChart3 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { PersonStatsView } from "@/lib/types";
import { ErrorText } from "../ui";

const seconds = (ms: number) => `${(ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;

/** Mes statistiques, cumulées partie après partie : chiffres clés, styles, titres gagnés. */
export function StatsPanel() {
  const [stats, setStats] = useState<PersonStatsView | null | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ stats: PersonStatsView | null }>("/api/accounts/me/stats", { account: true })
      .then((r) => setStats(r.stats))
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ErrorText>{error}</ErrorText>;
  if (stats === undefined) return null;

  return (
    <section className="card space-y-5">
      <div className="flex items-start gap-3">
        <BarChart3 size={20} className="mt-0.5 shrink-0 text-accent" />
        <div>
          <h2 className="text-lg font-semibold">Mes stats</h2>
          <p className="text-sm text-muted">Mises à jour à la fin de chaque partie. Visibles seulement par toi.</p>
        </div>
      </div>

      {!stats ? (
        <p className="rounded-lg bg-surface-2 px-3 py-6 text-center text-sm text-muted">
          Termine une première partie pour voir tes stats : bonnes réponses, styles de tes morceaux, titres gagnés.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Tile label="Parties" value={String(stats.games)} hint={`${stats.wins} gagnée${stats.wins > 1 ? "s" : ""}`} />
            <Tile label="Bonnes réponses" value={`${stats.accuracy} %`} hint={`${stats.correct} sur ${stats.rounds}`} />
            <Tile label="Points par partie" value={String(stats.average)} hint={`record : ${stats.bestGame}`} />
            <Tile label="Plus rapide" value={stats.fastestMs !== null ? seconds(stats.fastestMs) : "—"} hint="bonne réponse" />
            <Tile label="Pouces reçus" value={`+${stats.likes}`} hint={`${stats.dislikes} vers le bas`} />
            <Tile label="Titres gagnés" value={String(stats.titles.reduce((n, t) => n + t.count, 0))} hint="en fin de partie" />
          </dl>

          {stats.genres.length > 0 && (
            <GenreBars title="Les styles de tes morceaux" hint="Style Deezer de l'album de chacun de tes morceaux passés en partie." rows={stats.genres} />
          )}
          {stats.heard.length > 0 && (
            <GenreBars title="Ce que tu as entendu en partie" hint="Tous les morceaux des parties que tu as jouées." rows={stats.heard.slice(0, 5)} small />
          )}

          {stats.titles.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Tes titres</h3>
              <ul className="flex flex-wrap gap-2">
                {stats.titles.map((t) => (
                  <li key={t.id} className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 text-sm">
                    <span aria-hidden>{t.emoji}</span>
                    <span className="font-semibold">{t.name}</span>
                    <span className="text-muted tabular-nums">×{t.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums leading-tight">{value}</dd>
      <dd className="text-xs text-muted">{hint}</dd>
    </div>
  );
}

/**
 * Parts de chaque style, en barres horizontales : une seule série, donc une seule couleur et pas de
 * légende. La liste porte les chiffres en clair (elle sert aussi de tableau pour les lecteurs d'écran).
 */
function GenreBars({ title, hint, rows, small = false }: { title: string; hint: string; rows: { name: string; count: number; percent: number }[]; small?: boolean }) {
  const max = Math.max(...rows.map((r) => r.percent), 1);
  return (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <ol className="space-y-1.5">
        {rows.map((r, i) => (
          <li
            key={r.name}
            className="grid grid-cols-[minmax(6rem,9rem)_1fr_3.5rem] items-center gap-3 text-sm"
            title={`${r.name} : ${r.count} morceau${r.count > 1 ? "x" : ""} (${r.percent} %)`}
          >
            <span className="truncate">{r.name}</span>
            <span className={`relative block ${small ? "h-2" : "h-3"}`}>
              <motion.span
                className={`absolute inset-y-0 left-0 rounded-r ${small ? "bg-muted/60" : "bg-accent"}`}
                initial={{ width: 0 }}
                animate={{ width: `${(r.percent / max) * 100}%` }}
                transition={{ delay: 0.05 * i, type: "spring", stiffness: 120, damping: 20 }}
              />
            </span>
            <span className="text-right tabular-nums text-muted">{r.percent} %</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
