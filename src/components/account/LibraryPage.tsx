/* eslint-disable @next/next/no-img-element -- pochettes Deezer, pas besoin d'optimisation */
"use client";

import { Ban, FileSpreadsheet, LayoutGrid, Link2, List, Music, Plus, RefreshCw, Search, Sparkles, Trash2, Undo2, UserRound, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type AccountSession } from "@/lib/client";
import { STYLES, topTag, trackStyles, type ArtistTag, type StyleId } from "@/lib/styles";
import { artistCore, fold, trackKey } from "@/lib/text";
import type { AccountView, LibraryDetail } from "@/lib/types";
import { ErrorText, Panel } from "../ui";
import { AddTracks } from "./AddTracks";
import { LibraryImports } from "./LibraryImports";
import { useMyAccount } from "./useMyAccount";

const PAGE = 60;
/** Titres envoyés au serveur par requête de pochettes (le même maximum que côté serveur). */
const BATCH = 12;
/** Artistes envoyés par requête de styles MusicBrainz (une requête par seconde côté serveur). */
const ARTIST_BATCH = 3;

type Track = AccountView["tracks"][number];
type Row = Track & { key: string; index: number; hay: string; core: string };
type SortId = "added" | "recent" | "title" | "artist";
type StyleFilter = StyleId | "unknown" | "missing" | null;

const SORTS: { id: SortId; label: string }[] = [
  { id: "added", label: "Ordre d'ajout" },
  { id: "recent", label: "Derniers ajoutés" },
  { id: "title", label: "Titre (A → Z)" },
  { id: "artist", label: "Artiste (A → Z)" },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
/** Pochette, album ou styles encore à chercher sur Deezer. */
const needsLookup = (d: LibraryDetail | undefined) => !d || (d.found && d.genres === null);

export function LibraryPage({ session }: { session: AccountSession }) {
  const { me, error, reload } = useMyAccount(session);
  // Lien « Ajouter des musiques » du profil : /bibliotheque#ajouter ouvre directement le panneau.
  const [adding, setAdding] = useState(() => typeof window !== "undefined" && window.location.hash === "#ajouter");
  const loaded = me !== null;

  useEffect(() => {
    if (loaded && window.location.hash === "#ajouter") document.getElementById("ajouter")?.scrollIntoView({ behavior: "smooth" });
  }, [loaded]);

  if (!me) {
    return error ? <ErrorText>{error}</ErrorText> : <p className="text-center text-muted">Chargement de ta bibliothèque…</p>;
  }
  const open = adding || me.tracks.length === 0;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Ma bibliothèque</h1>
          <p className="text-sm text-muted">
            {plural(me.tracks.length, "titre")} · visible seulement par toi, les autres voient juste ce nombre.
          </p>
        </div>
        {!open && (
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus size={16} /> Ajouter des musiques
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="add" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <AddPanel me={me} onChange={reload} onClose={me.tracks.length > 0 ? () => setAdding(false) : undefined} />
          </motion.div>
        )}
      </AnimatePresence>
      {me.tracks.length > 0 && <Browser me={me} onChange={reload} />}
    </div>
  );
}

// ---------------------------------------------------------------------------

function AddPanel({ me, onChange, onClose }: { me: AccountView; onChange: () => void; onClose?: () => void }) {
  const [tab, setTab] = useState<"one" | "csv">(me.tracks.length === 0 ? "csv" : "one");
  const tabs = [
    { id: "one" as const, label: "Un titre ou un lien", icon: <Link2 size={15} /> },
    { id: "csv" as const, label: "Un fichier CSV", icon: <FileSpreadsheet size={15} /> },
  ];
  return (
    <Panel
      id="ajouter"
      icon={<Plus size={17} />}
      title="Ajouter des musiques"
      hint="Un son trouvé par recherche ou par lien, ou tout un export de ta plateforme."
      action={
        onClose && (
          <button type="button" className="rounded p-1 text-muted hover:text-text" onClick={onClose} aria-label="Fermer l'ajout de musiques">
            <X size={18} />
          </button>
        )
      }
    >
      <div role="tablist" aria-label="Façon d'ajouter" className="inline-flex rounded-lg border border-line bg-surface-2 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
              tab === t.id ? "bg-accent text-white" : "text-muted hover:text-text"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{tab === "one" ? <AddTracks onChange={onChange} /> : <LibraryImports me={me} onChange={onChange} />}</div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------

function Browser({ me, onChange }: { me: AccountView; onChange: () => void }) {
  const [details, setDetails] = useState<Record<string, LibraryDetail>>({});
  // Styles MusicBrainz des artistes déjà cherchés (clé : artistCore). Absent : pas encore cherché.
  const [artistTags, setArtistTags] = useState<Record<string, ArtistTag[]>>({});
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState<StyleFilter>(null);
  const [source, setSource] = useState("all");
  const [artist, setArtist] = useState<string | null>(null);
  const [sort, setSort] = useState<SortId>("added");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [shown, setShown] = useState(PAGE);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);

  // Ce que le serveur sait déjà (sans appeler Deezer) : tout de suite, pour toute la bibliothèque.
  useEffect(() => {
    api<{ details: Record<string, LibraryDetail>; artistTags: Record<string, ArtistTag[]> }>("/api/accounts/me/tracks/details", { account: true })
      .then((r) => {
        setDetails((d) => ({ ...r.details, ...d }));
        setArtistTags((a) => ({ ...r.artistTags, ...a }));
      })
      .catch((e: Error) => setError(e.message));
  }, [me.tracks.length]);

  const rows = useMemo<Row[]>(
    () => me.tracks.map((t, index) => ({ ...t, index, key: trackKey(t.title, t.artist), hay: fold(`${t.title} ${t.artist}`), core: artistCore(t.artist) })),
    [me.tracks],
  );
  // Style d'un titre : celui de son artiste sur MusicBrainz, sinon celui de son album sur Deezer.
  const stylesByKey = useMemo(() => {
    const m = new Map<string, Set<StyleId>>();
    for (const r of rows) {
      const families = trackStyles(artistTags[r.core], details[r.key]?.genres);
      if (families.size > 0) m.set(r.key, families);
    }
    return m;
  }, [rows, details, artistTags]);
  /** Ce qu'on affiche comme style : le plus voté sur MusicBrainz, sinon celui de l'album. */
  const styleNameOf = (r: Row) => topTag(artistTags[r.core]) ?? details[r.key]?.genres?.[0] ?? null;

  const sourceName = useMemo(() => {
    const m = new Map<string | null, string>([[null, "Bibliothèque d'origine"]]);
    for (const f of me.files) m.set(f.id, f.filename);
    return m;
  }, [me.files]);

  const artists = useMemo(() => countArtists(rows), [rows]);

  const styleCounts = useMemo(() => {
    const c = new Map<StyleFilter, number>();
    const bump = (k: StyleFilter) => c.set(k, (c.get(k) ?? 0) + 1);
    for (const r of rows) {
      const d = details[r.key];
      const families = stylesByKey.get(r.key);
      if (d && !d.found) bump("missing");
      else if (!families) bump("unknown");
      else for (const s of families) bump(s);
    }
    return c;
  }, [rows, details, stylesByKey]);

  // Titres dans le style et la provenance choisis : la liste d'artistes proposés en dépend
  // (style Metal → seulement les artistes qui ont des titres metal).
  const scoped = useMemo(
    () =>
      rows.filter((r) => {
        if (source !== "all" && (source === "origin" ? r.source !== null : r.source !== source)) return false;
        const d = details[r.key];
        if (style === "missing" && !(d && !d.found)) return false;
        if (style === "unknown" && (stylesByKey.has(r.key) || (d && !d.found))) return false;
        if (style && style !== "missing" && style !== "unknown" && !stylesByKey.get(r.key)?.has(style)) return false;
        return true;
      }),
    [rows, details, stylesByKey, source, style],
  );
  const scopedArtists = useMemo(() => countArtists(scoped), [scoped]);

  // Artistes qui correspondent à la recherche : proposés sous la barre, un clic filtre dessus.
  const q = fold(query).trim();
  const artistHits = useMemo(() => (q.length < 2 ? [] : scopedArtists.filter(([name]) => fold(name).includes(q)).slice(0, 8)), [q, scopedArtists]);

  const filtered = useMemo(() => {
    const list = scoped.filter((r) => {
      if (artist !== null && r.artist !== artist) return false;
      const d = details[r.key];
      if (q && !r.hay.includes(q) && !(d?.album && fold(d.album).includes(q))) return false;
      return true;
    });
    const byText = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" });
    if (sort === "recent") list.reverse();
    else if (sort === "title") list.sort((a, b) => byText(a.title, b.title) || byText(a.artist, b.artist));
    else if (sort === "artist") list.sort((a, b) => byText(a.artist, b.artist) || byText(a.title, b.title));
    return list;
  }, [scoped, details, q, artist, sort]);

  const visible = useMemo(() => filtered.slice(0, shown), [filtered, shown]);
  const known = rows.length - rows.filter((r) => needsLookup(details[r.key])).length;
  const artistCount = useMemo(() => new Set(rows.map((r) => r.core)).size, [rows]);
  const artistsKnown = useMemo(() => new Set(rows.filter((r) => artistTags[r.core]).map((r) => r.core)).size, [rows, artistTags]);

  // --- Recherche des pochettes et styles sur Deezer, par petits paquets -------------------------------
  // Les titres affichés passent en premier ; « Tout analyser » met le reste de la bibliothèque à la suite.
  const queue = useRef<Row[]>([]);
  const asked = useRef(new Set<string>());
  // Styles des artistes sur MusicBrainz : une autre file, par paquets de 3 (MusicBrainz : une requête toutes les 1,5 s).
  const artistQueue = useRef<Row[]>([]);
  const askedArtists = useRef(new Set<string>());
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      while (alive.current && (queue.current.length > 0 || artistQueue.current.length > 0)) {
        // Un paquet d'artistes, puis un paquet de titres : les deux avancent ensemble.
        const artistsBatch = artistQueue.current.splice(0, ARTIST_BATCH);
        if (artistsBatch.length > 0) {
          try {
            const r = await api<{ artistTags: Record<string, ArtistTag[]> }>("/api/accounts/me/artists/styles", {
              body: { artists: artistsBatch.map((row) => row.artist) },
              account: true,
              timeoutMs: 60_000,
            });
            if (alive.current) setArtistTags((a) => ({ ...a, ...r.artistTags }));
          } catch (e) {
            if (alive.current) setError((e as Error).message);
            for (const row of artistQueue.current) askedArtists.current.delete(row.core);
            artistQueue.current = [];
          }
        }
        const batch = queue.current.splice(0, BATCH);
        if (batch.length === 0) continue;
        try {
          const r = await api<{ details: Record<string, LibraryDetail> }>("/api/accounts/me/tracks/details", {
            body: { tracks: batch.map(({ title, artist }) => ({ title, artist })) },
            account: true,
            timeoutMs: 60_000,
          });
          if (alive.current) setDetails((d) => ({ ...d, ...r.details }));
        } catch (e) {
          if (alive.current) setError((e as Error).message);
          for (const row of queue.current) asked.current.delete(row.key);
          queue.current = [];
        }
      }
    } finally {
      running.current = false;
      if (alive.current) setScanning(false);
    }
  }, []);

  /** Un titre par artiste pas encore cherché sur MusicBrainz (ni en cours). */
  const newArtists = useCallback(
    (list: Row[]) => {
      const out: Row[] = [];
      for (const r of list) {
        if (artistTags[r.core] || askedArtists.current.has(r.core)) continue;
        askedArtists.current.add(r.core);
        out.push(r);
      }
      return out;
    },
    [artistTags],
  );

  useEffect(() => {
    const missing = visible.filter((r) => needsLookup(details[r.key]) && !asked.current.has(r.key));
    for (const r of missing) asked.current.add(r.key);
    const artistsToAsk = newArtists(visible);
    if (missing.length === 0 && artistsToAsk.length === 0) return;
    queue.current = [...missing, ...queue.current];
    artistQueue.current = [...artistsToAsk, ...artistQueue.current];
    void pump();
  }, [visible, details, pump, newArtists]);

  const scanAll = () => {
    const missing = rows.filter((r) => needsLookup(details[r.key]) && !asked.current.has(r.key));
    for (const r of missing) asked.current.add(r.key);
    queue.current.push(...missing);
    // Artistes : ceux qui ont le plus de titres d'abord.
    const order = new Map(artists.map(([name], i) => [name, i]));
    artistQueue.current.push(...newArtists([...rows].sort((a, b) => (order.get(a.artist) ?? 0) - (order.get(b.artist) ?? 0))));
    setError("");
    setScanning(true);
    void pump();
  };
  const stopScan = () => {
    for (const r of queue.current) asked.current.delete(r.key);
    for (const r of artistQueue.current) askedArtists.current.delete(r.core);
    queue.current = [];
    artistQueue.current = [];
    setScanning(false);
  };

  // --- Retirer un titre, remettre les titres d'origine ------------------------------------------------
  const remove = async (t: Track) => {
    if (removing !== null) return; // un retrait à la fois : ils réécrivent les mêmes fichiers
    if (!window.confirm(`Retirer « ${t.title} » de ta bibliothèque ? Il ne sera plus tiré en partie.`)) return;
    setError("");
    setRemoving(trackKey(t.title, t.artist));
    try {
      await api("/api/accounts/me/tracks", { method: "DELETE", body: { title: t.title, artist: t.artist }, account: true });
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRemoving(null);
    }
  };
  // Artistes exclus de mes parties : ils restent ici, grisés, mais ne sont jamais tirés chez moi.
  const excludedSet = useMemo(() => new Set(me.excludedArtists.map(artistCore)), [me.excludedArtists]);
  const isExcluded = (name: string) => excludedSet.has(artistCore(name));
  const [toggling, setToggling] = useState(false);
  const setExcluded = async (name: string, excluded: boolean) => {
    setError("");
    setToggling(true);
    try {
      await api("/api/accounts/me/artists", { method: "PATCH", body: { artist: name, excluded }, account: true });
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setToggling(false);
    }
  };

  const restore = async () => {
    setError("");
    try {
      await api("/api/accounts/me/tracks/restore", { method: "POST", account: true });
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const filtersOn = query !== "" || style !== null || source !== "all" || artist !== null;
  const resetFilters = () => {
    setQuery("");
    setStyle(null);
    setSource("all");
    setArtist(null);
    setShown(PAGE);
  };
  const pickStyle = (s: StyleFilter) => {
    setStyle((cur) => (cur === s ? null : s));
    // L'artiste choisi n'a peut-être rien dans ce style : on repart de tous les artistes du style.
    setArtist(null);
    setShown(PAGE);
  };
  const percent = rows.length ? Math.round(((known / rows.length + artistsKnown / Math.max(1, artistCount)) / 2) * 100) : 100;
  const allKnown = known >= rows.length && artistsKnown >= artistCount;

  return (
    <Panel
      icon={<Music size={17} />}
      title="Mes titres"
      hint={`${plural(rows.length, "titre")} · ${plural(artists.length, "artiste")}`}
      action={
        <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5" role="group" aria-label="Affichage">
          {(
            [
              ["grid", <LayoutGrid key="g" size={16} />, "Pochettes"],
              ["list", <List key="l" size={16} />, "Liste"],
            ] as const
          ).map(([id, icon, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              title={label}
              aria-label={label}
              onClick={() => setView(id)}
              className={`rounded-md p-1.5 ${view === id ? "bg-accent text-white" : "text-muted hover:text-text"}`}
            >
              {icon}
            </button>
          ))}
        </div>
      }
    >
      {/* Recherche (titre, artiste ou album), tri et provenance */}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            className="input pl-9 pr-9"
            placeholder="Un titre, un artiste, un album…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            aria-label="Chercher dans ma bibliothèque"
          />
          {query && (
            <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-text" onClick={() => setQuery("")} aria-label="Effacer la recherche">
              <X size={15} />
            </button>
          )}
        </label>
        <select className="input sm:w-44" value={sort} onChange={(e) => setSort(e.target.value as SortId)} aria-label="Trier">
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          className="input sm:w-52"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setShown(PAGE);
          }}
          aria-label="Filtrer par provenance"
        >
          <option value="all">Toutes les provenances</option>
          {me.builtinCount > 0 && <option value="origin">Bibliothèque d&apos;origine</option>}
          {me.files.map((f) => (
            <option key={f.id} value={f.id}>
              {f.filename}
            </option>
          ))}
        </select>
      </div>
      {artistHits.length > 0 && artist === null && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-xs text-muted">Artistes :</span>
          {artistHits.map(([name, n]) => (
            <Chip
              key={name}
              on={false}
              count={n}
              onClick={() => {
                setArtist(name);
                setQuery("");
                setShown(PAGE);
              }}
            >
              <UserRound size={13} /> {name || "Artiste inconnu"}
            </Chip>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par style">
        <Chip on={style === null} onClick={() => pickStyle(null)}>
          Tous les styles
        </Chip>
        {STYLES.filter((s) => (styleCounts.get(s.id) ?? 0) > 0 || style === s.id).map((s) => (
          <Chip key={s.id} on={style === s.id} onClick={() => pickStyle(s.id)} count={styleCounts.get(s.id) ?? 0}>
            <span aria-hidden>{s.emoji}</span> {s.label}
          </Chip>
        ))}
        {(styleCounts.get("unknown") ?? 0) > 0 && (
          <Chip on={style === "unknown"} onClick={() => pickStyle("unknown")} count={styleCounts.get("unknown") ?? 0} muted>
            Style pas encore connu
          </Chip>
        )}
        {(styleCounts.get("missing") ?? 0) > 0 && (
          <Chip on={style === "missing"} onClick={() => pickStyle("missing")} count={styleCounts.get("missing") ?? 0} muted>
            Introuvables sur Deezer
          </Chip>
        )}
      </div>

      <ArtistPicker
        artists={scopedArtists}
        value={artist}
        styleLabel={style && style !== "missing" && style !== "unknown" ? STYLES.find((x) => x.id === style)?.label : undefined}
        onChange={(a) => {
          setArtist(a);
          setShown(PAGE);
        }}
      />

      {artist !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
          <span>
            <strong>{artist || "Artiste inconnu"}</strong> · {plural(artists.find(([n]) => n === artist)?.[1] ?? 0, "titre")}
            {isExcluded(artist) && <span className="text-muted"> · exclu de tes parties</span>}
          </span>
          {isExcluded(artist) ? (
            <button type="button" className="btn btn-ghost px-3 py-1.5" disabled={toggling} onClick={() => setExcluded(artist, false)}>
              <Undo2 size={14} /> Remettre dans mes parties
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-ghost px-3 py-1.5"
              disabled={toggling}
              onClick={() => setExcluded(artist, true)}
              title="Ses titres restent dans ta bibliothèque, mais ne sont plus tirés chez toi"
            >
              <Ban size={14} /> Exclure de mes parties
            </button>
          )}
        </div>
      )}
      {me.excludedArtists.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-xs text-muted">Exclus de tes parties :</span>
          {me.excludedArtists.map((a) => (
            <span key={a} className="flex items-center gap-1 rounded-full border border-line bg-surface-2 py-0.5 pl-3 pr-1 text-muted">
              <button type="button" className="hover:text-text" onClick={() => setArtist(a)}>
                {a}
              </button>
              <button
                type="button"
                className="rounded-full p-1 hover:bg-surface hover:text-text"
                disabled={toggling}
                onClick={() => setExcluded(a, false)}
                aria-label={`Remettre ${a} dans mes parties`}
                title="Remettre dans mes parties"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Analyse : pochettes et styles de toute la bibliothèque */}
      <div className="space-y-2 rounded-lg border border-line bg-surface-2 px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-2">
            <Sparkles size={15} className="text-accent" />
            <span>
              Pochettes : <strong className="tabular-nums">{known.toLocaleString("fr-FR")}</strong> titres sur {rows.length.toLocaleString("fr-FR")} ·
              Styles : <strong className="tabular-nums">{artistsKnown.toLocaleString("fr-FR")}</strong> artistes sur {artistCount.toLocaleString("fr-FR")}
            </span>
          </span>
          {!allKnown &&
            (scanning ? (
              <button type="button" className="btn btn-ghost px-3 py-1.5" onClick={stopScan}>
                <RefreshCw size={14} className="animate-spin" /> Arrêter
              </button>
            ) : (
              <button type="button" className="btn btn-ghost px-3 py-1.5" onClick={scanAll}>
                Tout analyser
              </button>
            ))}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden>
          <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${percent}%` }} transition={{ type: "spring", stiffness: 80, damping: 20 }} />
        </div>
        {!allKnown && (
          <p className="text-xs text-muted">
            Les pochettes viennent de Deezer, les styles des artistes de MusicBrainz (votés par ses utilisateurs, plus fiables que les
            styles d&apos;album de Deezer, qui servent seulement en secours). Les titres affichés sont cherchés au fur et à mesure ;
            « Tout analyser » passe toute ta bibliothèque, environ un artiste par seconde (laisse la page ouverte) : les filtres par
            style deviennent complets, et les parties « que du rap » se préparent plus vite.
          </p>
        )}
      </div>

      <ErrorText>{error}</ErrorText>
      {me.excluded > 0 && (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
          {plural(me.excluded, "titre")} de ta bibliothèque d&apos;origine {me.excluded > 1 ? "retirés" : "retiré"}.
          <button type="button" className="btn btn-ghost px-3 py-1.5" onClick={restore}>
            <RefreshCw size={14} /> Tout remettre
          </button>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{filtersOn ? `${plural(filtered.length, "résultat")} sur ${rows.length.toLocaleString("fr-FR")}` : plural(rows.length, "titre")}</span>
        {filtersOn && (
          <button type="button" className="flex items-center gap-1 hover:text-text" onClick={resetFilters}>
            <X size={13} /> Effacer les filtres
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-lg bg-surface-2 px-3 py-8 text-center text-sm text-muted">Aucun titre ne correspond à ces filtres.</p>
      ) : view === "grid" ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {visible.map((r) => (
            <GridCard
              key={`${r.key}|${r.index}`}
              row={r}
              detail={details[r.key]}
              styles={stylesByKey.get(r.key)}
              styleName={styleNameOf(r)}
              excluded={isExcluded(r.artist)}
              removing={removing}
              onRemove={remove}
              onArtist={(a) => {
                setArtist(a);
                setShown(PAGE);
              }}
            />
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {visible.map((r) => (
            <ListRow
              key={`${r.key}|${r.index}`}
              row={r}
              detail={details[r.key]}
              styles={stylesByKey.get(r.key)}
              styleName={styleNameOf(r)}
              excluded={isExcluded(r.artist)}
              source={sourceName.get(r.source) ?? ""}
              removing={removing}
              onRemove={remove}
              onArtist={(a) => {
                setArtist(a);
                setShown(PAGE);
              }}
            />
          ))}
        </ul>
      )}
      {filtered.length > shown && (
        <button type="button" className="btn btn-ghost w-full" onClick={() => setShown((n) => n + PAGE)}>
          Afficher {Math.min(PAGE, filtered.length - shown)} de plus ({(filtered.length - shown).toLocaleString("fr-FR")} restants)
        </button>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------

/** Artistes d'une liste de titres, du plus présent au moins présent. */
function countArtists(list: Row[]): [string, number][] {
  const count = new Map<string, number>();
  for (const r of list) count.set(r.artist, (count.get(r.artist) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
}

const ARTISTS_SHOWN = 18;

/**
 * Choix d'un artiste parmi ceux du style et de la provenance choisis, avec sa propre recherche :
 * les plus présents d'abord, « Voir plus » pour les autres.
 */
function ArtistPicker({
  artists,
  value,
  styleLabel,
  onChange,
}: {
  artists: [string, number][];
  value: string | null;
  styleLabel?: string;
  onChange: (artist: string | null) => void;
}) {
  const [find, setFind] = useState("");
  const [limit, setLimit] = useState(ARTISTS_SHOWN);
  const f = fold(find).trim();
  const list = f ? artists.filter(([name]) => fold(name).includes(f)) : artists;
  // L'artiste choisi reste visible même s'il n'est pas dans les premiers.
  const head = list.slice(0, limit);
  const shown = value !== null && !head.some(([n]) => n === value) ? [...head, ...artists.filter(([n]) => n === value)] : head;

  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface-2/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          Artistes{styleLabel ? ` · ${styleLabel}` : ""} <span className="font-normal text-muted">({artists.length.toLocaleString("fr-FR")})</span>
        </p>
        <label className="relative w-full sm:w-56">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            className="input py-1.5 pl-8 text-sm"
            placeholder="Chercher un artiste"
            value={find}
            onChange={(e) => {
              setFind(e.target.value);
              setLimit(ARTISTS_SHOWN);
            }}
            aria-label="Chercher un artiste"
          />
        </label>
      </div>
      {list.length === 0 ? (
        <p className="text-xs text-muted">Aucun artiste ne correspond.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par artiste">
          <Chip on={value === null} onClick={() => onChange(null)}>
            Tous
          </Chip>
          {shown.map(([name, n]) => (
            <Chip key={name} on={value === name} count={n} onClick={() => onChange(value === name ? null : name)}>
              {name || "Artiste inconnu"}
              {value === name && <X size={13} />}
            </Chip>
          ))}
          {list.length > limit && (
            <button type="button" className="px-2 text-sm text-muted hover:text-text" onClick={() => setLimit((n) => n + ARTISTS_SHOWN * 2)}>
              Voir plus ({(list.length - limit).toLocaleString("fr-FR")})
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Chip({ on, onClick, count, muted = false, children }: { on: boolean; onClick: () => void; count?: number; muted?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
        on ? "border-accent bg-accent-soft text-text" : `border-line bg-surface-2 hover:border-muted ${muted ? "text-muted" : "text-text"}`
      }`}
    >
      {children}
      {count !== undefined && <span className="tabular-nums text-xs text-muted">{count.toLocaleString("fr-FR")}</span>}
    </button>
  );
}

/** Style du titre (le plus voté de son artiste, sinon celui de l'album), avec l'emoji de sa famille. */
function StyleTag({ name, styles }: { name: string | null; styles?: Set<StyleId> }) {
  if (!name) return null;
  const families = STYLES.filter((s) => styles?.has(s.id));
  return (
    <span
      className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted"
      title={families.length ? `${name} · ${families.map((f) => f.label).join(", ")}` : name}
    >
      {families[0] && <span aria-hidden>{families[0].emoji}</span>}
      <span className="truncate">{name}</span>
    </span>
  );
}

function CoverArt({ detail, size }: { detail?: LibraryDetail; size?: number }) {
  if (detail?.cover) {
    return <img src={detail.cover} alt="" loading="lazy" className="h-full w-full object-cover" style={size ? { width: size, height: size } : undefined} />;
  }
  return (
    <span className="flex h-full w-full items-center justify-center text-muted" style={size ? { width: size, height: size } : undefined}>
      {!detail ? <Music size={size ? 16 : 28} className="animate-pulse opacity-40" /> : <Music size={size ? 16 : 28} className="opacity-30" />}
    </span>
  );
}

type ItemProps = {
  row: Row;
  /** Style affiché (MusicBrainz, sinon l'album Deezer). */
  styleName: string | null;
  /** Artiste exclu de mes parties. */
  excluded: boolean;
  detail?: LibraryDetail;
  styles?: Set<StyleId>;
  removing: string | null;
  onRemove: (t: Track) => void;
  onArtist: (artist: string) => void;
};

function RemoveButton({ row, removing, onRemove, className }: Pick<ItemProps, "row" | "removing" | "onRemove"> & { className: string }) {
  return (
    <button
      type="button"
      className={`${className} disabled:animate-pulse`}
      title="Retirer de ma bibliothèque"
      aria-label={`Retirer ${row.title} de ma bibliothèque`}
      disabled={removing !== null}
      onClick={() => onRemove(row)}
    >
      <Trash2 size={15} />
    </button>
  );
}

function GridCard({ row, detail, styles, styleName, excluded, removing, onRemove, onArtist }: ItemProps) {
  return (
    <li className="group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface-2">
      <div className={`relative aspect-square bg-surface ${excluded ? "opacity-40 grayscale" : ""}`}>
        <CoverArt detail={detail} />
        {detail && !detail.found && (
          <span className="absolute inset-x-2 bottom-2 rounded bg-black/70 px-2 py-1 text-center text-[11px] text-white">Introuvable sur Deezer</span>
        )}
        <RemoveButton
          row={row}
          removing={removing}
          onRemove={onRemove}
          className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1.5 text-white opacity-0 transition-opacity hover:bg-accent focus-visible:opacity-100 group-hover:opacity-100"
        />
      </div>
      <div className="min-w-0 space-y-1 p-2.5">
        <p className="truncate text-sm font-semibold" title={row.title}>
          {row.title}
        </p>
        <button type="button" className="block max-w-full truncate text-left text-xs text-muted hover:text-text hover:underline" onClick={() => onArtist(row.artist)} title={`Voir les titres de ${row.artist}`}>
          {row.artist || "Artiste inconnu"}
        </button>
        <StyleTag name={styleName} styles={styles} />
        {excluded && <span className="block text-[11px] text-muted">Hors de mes parties</span>}
      </div>
    </li>
  );
}

function ListRow({ row, detail, styles, styleName, excluded, source, removing, onRemove, onArtist }: ItemProps & { source: string }) {
  return (
    <li className={`group flex items-center gap-3 px-3 py-2 text-sm ${excluded ? "opacity-50" : ""}`}>
      <span className="h-11 w-11 shrink-0 overflow-hidden rounded-md bg-surface-2">
        <CoverArt detail={detail} size={44} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{row.title}</span>
        <button type="button" className="block max-w-full truncate text-left text-xs text-muted hover:text-text hover:underline" onClick={() => onArtist(row.artist)}>
          {row.artist || "Artiste inconnu"}
          {detail?.album ? ` · ${detail.album}` : ""}
        </button>
      </span>
      <span className="hidden w-40 shrink-0 md:block">
        {excluded ? (
          <span className="text-xs text-muted">Hors de mes parties</span>
        ) : detail && !detail.found ? (
          <span className="text-xs text-muted">Introuvable sur Deezer</span>
        ) : (
          <StyleTag name={styleName} styles={styles} />
        )}
      </span>
      <span className="hidden w-36 shrink-0 truncate text-xs text-muted lg:block" title={source}>
        {source}
      </span>
      <RemoveButton
        row={row}
        removing={removing}
        onRemove={onRemove}
        className="shrink-0 rounded p-1 text-muted opacity-60 transition-opacity hover:text-accent-hover hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
      />
    </li>
  );
}
