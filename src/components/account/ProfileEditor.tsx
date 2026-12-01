"use client";

import { Camera, Check, Library, LogOut, Palette, Pencil, Plus, ShieldAlert, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { api, forgetAccountSession, type AccountSession } from "@/lib/client";
import type { AccountView } from "@/lib/types";
import { ErrorText, Panel } from "../ui";
import { ProfileStyle } from "./ProfileStyle";
import { StatsPanel } from "./StatsPanel";
import { useMyAccount } from "./useMyAccount";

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

export function ProfileEditor({ session }: { session: AccountSession }) {
  const { me, error, reload } = useMyAccount(session);

  if (!me) {
    return error ? <ErrorText>{error}</ErrorText> : <p className="text-center text-muted">Chargement du profil…</p>;
  }
  return (
    <div className="space-y-5">
      <Identity me={me} onChange={reload} />
      <div className="grid gap-5 lg:grid-cols-2">
        <LibrarySummary me={me} />
        <Panel icon={<Palette size={17} />} title="Apparence" hint="Ce que les autres voient de toi dans le salon.">
          <ProfileStyle me={me} onChange={reload} />
        </Panel>
      </div>
      <StatsPanel />
      <AccountPanel me={me} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function Identity({ me, onChange }: { me: AccountView; onChange: () => void }) {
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
            {me.builtin && " · profil d'origine"}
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
          </div>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

// ---------------------------------------------------------------------------

/** Aperçu de ma bibliothèque ; tout le détail (pochettes, filtres, ajouts) est sur la page Bibliothèque. */
function LibrarySummary({ me }: { me: AccountView }) {
  const { artists, top } = useMemo(() => {
    const count = new Map<string, number>();
    for (const t of me.tracks) {
      const a = t.artist.trim() || "Artiste inconnu";
      count.set(a, (count.get(a) ?? 0) + 1);
    }
    return { artists: count.size, top: [...count].sort((a, b) => b[1] - a[1]).slice(0, 6) };
  }, [me.tracks]);
  const sources = me.files.length + (me.builtinCount > 0 ? 1 : 0);

  return (
    <Panel
      icon={<Library size={17} />}
      title="Ma bibliothèque"
      hint="Visible seulement par toi : les autres voient juste ton nombre de titres."
      action={
        <Link href="/bibliotheque" className="btn btn-ghost shrink-0 px-3 py-1.5">
          Ouvrir
        </Link>
      }
    >
      <dl className="grid grid-cols-3 gap-2">
        <Tile label="Titres" value={me.tracks.length} />
        <Tile label="Artistes" value={artists} />
        <Tile label={sources > 1 ? "Sources" : "Source"} value={sources} />
      </dl>
      {top.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Tes artistes les plus présents</h3>
          <ul className="flex flex-wrap gap-2">
            {top.map(([name, n]) => (
              <li key={name} className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 text-sm">
                <span className="max-w-40 truncate font-medium">{name}</span>
                <span className="tabular-nums text-muted">{n}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-lg bg-surface-2 px-3 py-4 text-center text-sm text-muted">Aucun titre pour l&apos;instant : ajoute tes premières musiques.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href="/bibliotheque#ajouter" className="btn btn-primary">
          <Plus size={16} /> Ajouter des musiques
        </Link>
        <Link href="/bibliotheque" className="btn btn-ghost">
          Pochettes, styles et filtres
        </Link>
      </div>
    </Panel>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums leading-tight">{value.toLocaleString("fr-FR")}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------

function AccountPanel({ me }: { me: AccountView }) {
  const [error, setError] = useState("");
  return (
    <Panel icon={<ShieldAlert size={17} />} title="Compte" hint="Connexion sur cet appareil et suppression du profil.">
      <div className="flex flex-wrap gap-2">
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
        {!me.builtin && (
          <button
            type="button"
            className="btn btn-ghost text-accent-hover"
            onClick={async () => {
              if (!window.confirm("Supprimer définitivement ton profil ? Ta photo et tes musiques importées sont effacées.")) return;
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
        )}
      </div>
      {!me.builtin && <p className="text-xs text-muted">Supprimer le profil efface ta photo et tes musiques importées. Les parties déjà jouées ne changent pas.</p>}
      <ErrorText>{error}</ErrorText>
    </Panel>
  );
}
