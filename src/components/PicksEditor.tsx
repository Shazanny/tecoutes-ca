"use client";

import { useEffect, useState } from "react";
import { api, roomAction } from "@/lib/client";
import type { RoomState } from "@/lib/types";
import { Cover, ErrorText } from "./ui";

type Result = { deezerId: number; title: string; artist: string; cover: string | null };

/** Mode de secours : un joueur sans bibliothèque choisit ses morceaux dans le catalogue Deezer. */
export function PicksEditor({ state, needed, refresh }: { state: RoomState; needed: number; refresh: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        setResults(await api<Result[]>(`/api/deezer/search?q=${encodeURIComponent(q)}`));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  const act = async (body: unknown) => {
    setError("");
    try {
      await roomAction(state.code, "picks", body);
      refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const shown = q.trim().length < 2 ? [] : results;
  const chosen = new Set(state.myPicks.map((p) => `${p.title}|${p.artist}`));

  return (
    <section className="card space-y-3">
      <div>
        <h2 className="font-semibold">Tes morceaux</h2>
        <p className="text-sm text-muted">
          Tu n&apos;as pas de bibliothèque importée : choisis au moins {needed} morceaux que tu écoutes. Les autres ne voient pas ta liste.
        </p>
      </div>
      <p className="text-sm">
        <span className={state.myPicks.length >= needed ? "font-semibold text-good" : "font-semibold"}>{state.myPicks.length}</span>/{needed} choisis
      </p>
      {state.myPicks.length > 0 && (
        <ul className="space-y-1.5">
          {state.myPicks.map((p) => (
            <li key={p.id} className="flex items-center gap-3 text-sm">
              <Cover src={p.cover} size={36} />
              <span className="min-w-0 flex-1 truncate">
                {p.title} <span className="text-muted">· {p.artist}</span>
              </span>
              <button className="text-muted hover:text-accent" onClick={() => act({ action: "remove", pickId: p.id })} title="Retirer">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input className="input" placeholder="Chercher un titre ou un artiste…" value={q} onChange={(e) => setQ(e.target.value)} />
      {searching && <p className="text-xs text-muted">Recherche…</p>}
      <ul className="max-h-72 space-y-1.5 overflow-y-auto">
        {shown.map((r) => (
          <li key={r.deezerId} className="flex items-center gap-3 text-sm">
            <Cover src={r.cover} size={36} />
            <span className="min-w-0 flex-1 truncate">
              {r.title} <span className="text-muted">· {r.artist}</span>
            </span>
            <button className="btn btn-ghost px-2.5 py-1 text-xs" disabled={chosen.has(`${r.title}|${r.artist}`)} onClick={() => act({ deezerId: r.deezerId })}>
              Ajouter
            </button>
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
