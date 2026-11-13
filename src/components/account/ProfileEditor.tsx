"use client";

import { Camera, Check, CircleAlert, FileSpreadsheet, LogOut, Pencil, Plus, RefreshCw, Search, Trash2, Upload, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, ApiError, forgetAccountSession, type AccountSession } from "@/lib/client";
import { AddTracks } from "./AddTracks";
import { fold } from "@/lib/text";
import { ProfileStyle } from "./ProfileStyle";
import type { AccountView, ImportResult } from "@/lib/types";
import { ErrorText } from "../ui";
import { StatsPanel } from "./StatsPanel";

const PAGE = 100;

/** Recadre la photo en carré et la réduit avant l'envoi (quelques dizaines de Ko). */
async function squareImage(file: File, size = 320): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Cette image ne s'ouvre pas : essaie un JPEG ou un PNG.");
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.88));
  const webp = await encode("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("Impossible de préparer la photo.");
  return jpeg;
}

function skippedText(skipped: Record<string, number>) {
  return Object.entries(skipped)
    .map(([reason, n]) => `${n} ${reason}`)
    .join(", ");
}

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export function ProfileEditor({ session }: { session: AccountSession }) {
  const [me, setMe] = useState<AccountView | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    api<AccountView>("/api/accounts/me", { account: true })
      .then(setMe)
      .catch((e: ApiError) => {
        if (e.status === 401) forgetAccountSession();
        else setError(e.message);
      });
  }, [session.token, version]);

  if (!me) {
    return error ? <ErrorText>{error}</ErrorText> : <p className="text-center text-muted">Chargement du profil…</p>;
  }
  return (
    <div className="space-y-5">
      <Header me={me} onChange={reload} />
      <StatsPanel />
      <Imports me={me} onChange={reload} />
      <Library me={me} onChange={reload} />
      {!me.builtin && <DangerZone />}
    </div>
  );
}

// ---------------------------------------------------------------------------

function Header({ me, onChange }: { me: AccountView; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.name);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const blob = await squareImage(file);
      await api("/api/accounts/me/avatar", { body: blob, account: true });
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="card space-y-4">
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="group relative shrink-0 rounded-full"
          aria-label="Changer ma photo de profil"
          disabled={busy}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- photo servie par l'API, déjà réduite */}
          <img
            src={me.avatar}
            alt={`Photo de ${me.name}`}
            width={112}
            height={112}
            className="h-28 w-28 rounded-full border border-line bg-surface-2 object-cover"
            style={me.color ? { borderColor: me.color, borderWidth: 5 } : undefined}
          />
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <Camera size={26} />
          </span>
          {busy && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60 text-xs text-white">Envoi…</span>}
        </button>
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />

        <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
          {editing ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => api("/api/accounts/me", { method: "PATCH", body: { name }, account: true })).then(() => setEditing(false));
              }}
            >
              <input className="input" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-label="Prénom" />
              <button className="btn btn-primary" aria-label="Enregistrer">
                <Check size={16} />
              </button>
              <button type="button" className="btn btn-ghost" aria-label="Annuler" onClick={() => setEditing(false)}>
                <X size={16} />
              </button>
            </form>
          ) : (
            <h1 className="flex items-center justify-center gap-2 text-3xl font-bold sm:justify-start">
              {me.name}
              {!me.builtin && (
                <button type="button" className="text-muted hover:text-text" aria-label="Modifier mon prénom" onClick={() => setEditing(true)}>
                  <Pencil size={16} />
                </button>
              )}
            </h1>
          )}
          {me.tagline && <p className="text-sm italic text-muted">« {me.tagline} »</p>}
          <p className="text-sm text-muted">
            {me.tracks.length} titre{me.tracks.length > 1 ? "s" : ""} dans ta bibliothèque
          </p>
          <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
            <button type="button" className="btn btn-ghost" onClick={() => input.current?.click()} disabled={busy}>
              <Camera size={16} /> {me.hasPhoto ? "Changer la photo" : "Ajouter une photo"}
            </button>
            {me.hasPhoto && (
              <button type="button" className="btn btn-ghost" onClick={() => run(() => api("/api/accounts/me/avatar", { method: "DELETE", account: true }))}>
                Retirer la photo
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                await api("/api/accounts/logout", { method: "POST", account: true }).catch(() => {});
                forgetAccountSession();
              }}
            >
              <LogOut size={16} /> Se déconnecter
            </button>
          </div>
        </div>
      </div>
      <ProfileStyle me={me} onChange={onChange} />
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Imports({ me, onChange }: { me: AccountView; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const [replacing, setReplacing] = useState<{ id: string; filename: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [error, setError] = useState("");

  /** Sans `replaceId`, les musiques s'ajoutent ; avec, le fichier choisi remplace celui-là. */
  const send = async (list: FileList | null, replaceId?: string) => {
    if (!list || list.length === 0) return;
    const form = new FormData();
    for (const f of Array.from(list)) form.append("file", f);
    setBusy(true);
    setError("");
    setResults([]);
    try {
      const path = replaceId ? `/api/accounts/me/library/${replaceId}` : "/api/accounts/me/library";
      setResults(await api<ImportResult[]>(path, { body: form, account: true, timeoutMs: 60000 }));
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setReplacing(null);
      if (input.current) input.current.value = "";
      if (replaceInput.current) replaceInput.current.value = "";
    }
  };

  const pickReplacement = (id: string, filename: string) => {
    setReplacing({ id, filename });
    replaceInput.current?.click();
  };

  const remove = async (id: string, filename: string) => {
    if (!window.confirm(`Retirer « ${filename} » de ta bibliothèque ?`)) return;
    setError("");
    try {
      await api(`/api/accounts/me/library/${id}`, { method: "DELETE", account: true });
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="card space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Mes musiques</h2>
          <p className="text-sm text-muted">
            Exports Spotify, Deezer, Apple Music ou YouTube Music en CSV. Un CSV avec quelques titres suffit pour en ajouter : ils
            rejoignent ta liste, sans doublons.{" "}
            <Link href="/tuto" className="font-semibold text-text underline underline-offset-2">
              Comment exporter mes musiques ?
            </Link>
          </p>
        </div>
        <button type="button" className="btn btn-primary shrink-0" onClick={() => input.current?.click()} disabled={busy}>
          <Plus size={16} /> Ajouter des musiques
        </button>
      </div>

      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void send(e.dataTransfer.files);
        }}
        disabled={busy}
        className={`flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
          over ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-muted"
        }`}
      >
        <motion.span animate={busy ? { y: [0, -4, 0] } : { y: 0 }} transition={busy ? { repeat: Infinity, duration: 0.8 } : {}}>
          <Upload size={28} className="text-accent" />
        </motion.span>
        <span className="font-semibold">{busy ? "Import en cours…" : "Glisse tes fichiers CSV ici"}</span>
        <span className="text-sm text-muted">ou clique pour les choisir : les musiques s&apos;ajoutent à ta liste</span>
      </button>
      <input ref={input} type="file" accept=".csv,.tsv,.txt,text/csv" multiple className="hidden" onChange={(e) => send(e.target.files)} />
      <AddTracks onChange={onChange} />
      <input
        ref={replaceInput}
        type="file"
        accept=".csv,.tsv,.txt,text/csv"
        className="hidden"
        onChange={(e) => replacing && send(e.target.files, replacing.id)}
      />

      <AnimatePresence>
        {results.length > 0 && (
          <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0 }} className="space-y-2">
            {results.map((r) => (
              <li
                key={r.filename}
                className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${r.ok ? "bg-good/10 text-good" : "border border-accent/50 bg-accent-soft text-text"}`}
              >
                {r.ok ? <Check size={16} className="mt-0.5 shrink-0" /> : <CircleAlert size={16} className="mt-0.5 shrink-0 text-accent-hover" />}
                <span>
                  <span className="font-semibold">{r.filename}</span> :{" "}
                  {r.ok
                    ? `${r.replaced ? "remplacé, " : ""}${r.kept} titre${r.kept > 1 ? "s" : ""} lu${r.kept > 1 ? "s" : ""} sur ${r.rows} ligne${r.rows > 1 ? "s" : ""}, ${
                        r.fresh ?? r.kept
                      } nouveau${(r.fresh ?? r.kept) > 1 ? "x" : ""} dans ta liste`
                    : r.error}
                  {r.ok && Object.keys(r.skipped).length > 0 && <span className="block text-xs text-muted">Ignorées : {skippedText(r.skipped)}</span>}
                </span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      <ErrorText>{error}</ErrorText>

      {(me.builtinCount > 0 || me.files.length > 0) && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {me.builtinCount > 0 && (
            <li className="flex items-center gap-3 p-3">
              <FileSpreadsheet size={20} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Bibliothèque d&apos;origine</span>
                <span className="block text-xs text-muted">{me.builtinCount} titres, ajoutés avant la création des profils</span>
              </span>
            </li>
          )}
          <AnimatePresence initial={false}>
            {me.files.map((f) => (
              <motion.li key={f.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-3 p-3">
                <FileSpreadsheet size={20} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{f.filename}</span>
                  <span className="block text-xs text-muted">
                    {f.kept} titre{f.kept > 1 ? "s" : ""} sur {f.rows} ligne{f.rows > 1 ? "s" : ""} · {dateFr(f.uploadedAt)}
                    {Object.keys(f.skipped).length > 0 && ` · ignorées : ${skippedText(f.skipped)}`}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-ghost px-2"
                  title="Remplacer par un autre CSV"
                  aria-label={`Remplacer ${f.filename}`}
                  disabled={busy}
                  onClick={() => pickReplacement(f.id, f.filename)}
                >
                  <RefreshCw size={16} className={busy && replacing?.id === f.id ? "animate-spin" : ""} />
                </button>
                <button type="button" className="btn btn-ghost px-2" title="Supprimer" aria-label={`Retirer ${f.filename}`} onClick={() => remove(f.id, f.filename)}>
                  <Trash2 size={16} />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function Library({ me, onChange }: { me: AccountView; onChange: () => void }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);

  const remove = async (t: { title: string; artist: string }) => {
    if (removing !== null) return; // un retrait à la fois : ils réécrivent les mêmes fichiers
    if (!window.confirm(`Retirer « ${t.title} » de ta bibliothèque ? Il ne sera plus tiré en partie.`)) return;
    setError("");
    setRemoving(`${t.title}|${t.artist}`);
    try {
      await api("/api/accounts/me/tracks", { method: "DELETE", body: { title: t.title, artist: t.artist }, account: true });
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRemoving(null);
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
  const filtered = useMemo(() => {
    const q = fold(query).trim();
    if (!q) return me.tracks;
    return me.tracks.filter((t) => fold(`${t.title} ${t.artist}`).includes(q));
  }, [me.tracks, query]);

  return (
    <section className="card space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Ma bibliothèque</h2>
          <p className="text-sm text-muted">Visible seulement par toi : les autres voient juste ton nombre de titres.</p>
        </div>
        <label className="relative sm:w-64">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            className="input pl-9"
            placeholder="Chercher un titre ou un artiste"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
          />
        </label>
      </div>

      <ErrorText>{error}</ErrorText>
      {me.excluded > 0 && (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
          {me.excluded} titre{me.excluded > 1 ? "s" : ""} de ta bibliothèque d&apos;origine retiré{me.excluded > 1 ? "s" : ""}.
          <button type="button" className="btn btn-ghost px-3 py-1.5" onClick={restore}>
            <RefreshCw size={14} /> Tout remettre
          </button>
        </p>
      )}
      {me.tracks.length === 0 ? (
        <p className="rounded-lg bg-surface-2 px-3 py-6 text-center text-sm text-muted">Aucun titre pour l&apos;instant : importe un premier fichier CSV.</p>
      ) : (
        <>
          <p className="text-xs text-muted">
            {query ? `${filtered.length} résultat${filtered.length > 1 ? "s" : ""} sur ${me.tracks.length}` : `${me.tracks.length} titres`}
          </p>
          <ol className="max-h-[28rem] divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {filtered.slice(0, shown).map((t, i) => (
              <li key={`${t.title}|${t.artist}|${i}`} className="group flex items-center gap-3 px-3 py-2 text-sm">
                <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{t.title}</span>
                  <span className="block truncate text-xs text-muted">{t.artist}</span>
                </span>
                <button
                  type="button"
                  className="shrink-0 rounded p-1 text-muted opacity-60 transition-opacity hover:text-accent-hover hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100 disabled:animate-pulse"
                  title="Retirer de ma bibliothèque"
                  aria-label={`Retirer ${t.title} de ma bibliothèque`}
                  disabled={removing !== null}
                  onClick={() => remove(t)}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ol>
          {filtered.length > shown && (
            <button type="button" className="btn btn-ghost w-full" onClick={() => setShown((n) => n + PAGE)}>
              Afficher {Math.min(PAGE, filtered.length - shown)} de plus ({filtered.length - shown} restants)
            </button>
          )}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function DangerZone() {
  const [error, setError] = useState("");
  return (
    <section className="card space-y-3 border-accent/40">
      <h2 className="font-semibold">Supprimer mon profil</h2>
      <p className="text-sm text-muted">Ta photo et tes musiques importées sont effacées. Les parties déjà jouées ne changent pas.</p>
      <button
        type="button"
        className="btn btn-ghost text-accent-hover"
        onClick={async () => {
          if (!window.confirm("Supprimer définitivement ton profil ?")) return;
          try {
            await api("/api/accounts/me", { method: "DELETE", account: true });
            forgetAccountSession();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <Trash2 size={16} /> Supprimer mon profil
      </button>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
