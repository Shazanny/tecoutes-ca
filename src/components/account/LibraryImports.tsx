"use client";

import { Check, CircleAlert, FileSpreadsheet, RefreshCw, Trash2, Upload } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRef, useState } from "react";
import { api } from "@/lib/client";
import type { AccountView, ImportResult } from "@/lib/types";
import { ErrorText } from "../ui";

function skippedText(skipped: Record<string, number>) {
  return Object.entries(skipped)
    .map(([reason, n]) => `${n} ${reason}`)
    .join(", ");
}

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Import de CSV (glisser-déposer) et liste des fichiers déjà importés : remplacer, retirer. */
export function LibraryImports({ me, onChange }: { me: AccountView; onChange: () => void }) {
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
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Exports Spotify, Deezer, Apple Music ou YouTube Music en CSV. Un CSV avec quelques titres suffit : ils rejoignent ta liste, sans doublons.{" "}
        <Link href="/tuto" className="font-semibold text-text underline underline-offset-2">
          Comment exporter mes musiques ?
        </Link>
      </p>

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
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Mes fichiers</h3>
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
                <motion.li
                  key={f.id}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center gap-3 p-3"
                >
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
                  <button
                    type="button"
                    className="btn btn-ghost px-2"
                    title="Supprimer"
                    aria-label={`Retirer ${f.filename}`}
                    onClick={() => remove(f.id, f.filename)}
                  >
                    <Trash2 size={16} />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      )}
    </div>
  );
}
