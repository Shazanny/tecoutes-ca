"use client";

import { Check, Link2, Plus, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { api } from "@/lib/client";
import { parseMusicLink } from "@/lib/music-links";
import type { TrackCandidate } from "@/lib/types";
import { Cover, ErrorText } from "../ui";

const SERVICE: Record<string, string> = {
  deezer: "lien Deezer",
  "deezer-short": "lien Deezer",
  spotify: "lien Spotify",
  youtube: "lien YouTube",
  apple: "lien Apple Music",
};

/**
 * Ajouter un ou deux sons sans réexporter tout un CSV : coller un lien de morceau (Deezer, Spotify,
 * YouTube, Apple Music) ou chercher un titre, puis confirmer le bon résultat.
 */
export function AddTracks({ onChange }: { onChange: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<TrackCandidate[] | null>(null);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  // Un seul ajout à la fois : deux ajouts en même temps réécriraient le même fichier.
  const [adding, setAdding] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const kind = q.trim() ? parseMusicLink(q).kind : "search";

  const search = async () => {
    if (q.trim().length < 2) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const r = await api<{ results: TrackCandidate[] }>(`/api/accounts/me/tracks/search?q=${encodeURIComponent(q.trim())}`, { account: true });
      setResults(r.results);
    } catch (e) {
      setResults(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const add = async (t: TrackCandidate) => {
    if (adding !== null) return;
    setAdding(t.deezerId);
    setError("");
    try {
      const r = await api<{ added: number; already: number }>("/api/accounts/me/tracks", { body: { deezerIds: [t.deezerId] }, account: true });
      setAdded((s) => new Set(s).add(t.deezerId));
      setNote(r.added ? `« ${t.title} » ajouté à ta bibliothèque.` : `« ${t.title} » y était déjà.`);
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAdding(null);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-4">
      <div>
        <p className="flex items-center gap-2 font-semibold">
          <Link2 size={16} className="text-accent" /> Ajouter un ou deux sons
        </p>
        <p className="text-xs text-muted">Colle un lien de morceau (Deezer, Spotify, YouTube, Apple Music) ou cherche un titre : pas besoin de réexporter tout un CSV.</p>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            className="input pl-9"
            placeholder="https://open.spotify.com/track/…  ou  Orelsan Basique"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Lien ou recherche"
          />
        </label>
        <button className="btn btn-primary shrink-0" disabled={busy || q.trim().length < 2}>
          {busy ? "…" : "Chercher"}
        </button>
      </form>
      {kind !== "search" && <p className="text-xs text-muted">Reconnu : {SERVICE[kind]}</p>}
      <ErrorText>{error}</ErrorText>
      {note && <p className="text-sm text-good">{note}</p>}
      <AnimatePresence>
        {results && (
          <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0 }} className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {results.length === 0 && <li className="p-3 text-sm text-muted">Rien trouvé sur Deezer. Essaie avec le titre et l&apos;artiste.</li>}
            {results.map((t) => {
              const done = added.has(t.deezerId) || Boolean(t.owned);
              return (
                <li key={t.deezerId} className="flex items-center gap-3 p-2">
                  <Cover src={t.cover} size={40} />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-medium">{t.title}</span>
                    <span className="block truncate text-xs text-muted">{t.artist}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost px-3"
                    disabled={done || adding !== null}
                    onClick={() => add(t)}
                    aria-label={`Ajouter ${t.title}`}
                    aria-busy={adding === t.deezerId}
                  >
                    {done ? <Check size={16} className="text-good" /> : <Plus size={16} />}
                    {added.has(t.deezerId) ? "Ajouté" : t.owned ? "Déjà là" : adding === t.deezerId ? "Ajout…" : "Ajouter"}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
