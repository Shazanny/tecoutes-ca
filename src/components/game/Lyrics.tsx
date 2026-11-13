"use client";

import { Quote } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { LyricsView } from "@/lib/types";

/** "off" : partie classique. "loading" : paroles en route. Sinon, les paroles (ou null si introuvables). */
export type LyricsState = "off" | "loading" | LyricsView;

/**
 * Paroles du morceau en cours (mode difficile). Redemandées à la révélation : les mots cachés
 * (titre, artiste) n'arrivent qu'à ce moment-là.
 */
export function useLyrics(code: string, trackId: string | undefined, revealed: boolean, enabled: boolean): LyricsState {
  const [view, setView] = useState<LyricsView | null>(null);
  useEffect(() => {
    if (!enabled || !trackId) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = (attempt: number) =>
      api<LyricsView>(`/api/rooms/${code}/lyrics`, { code })
        .then((v) => !cancelled && setView(v))
        .catch(() => {
          if (!cancelled && attempt < 2) retry = setTimeout(() => load(attempt + 1), 1500);
        });
    void load(0);
    return () => {
      cancelled = true;
      clearTimeout(retry);
    };
  }, [code, trackId, revealed, enabled]);
  if (!enabled) return "off";
  return view && view.trackId === trackId ? view : "loading";
}

/** Les lignes de paroles, une par une. Les mots cachés sont des barres, puis apparaissent à la révélation. */
export function LyricsCard({ view, compact = false }: { view: LyricsView; compact?: boolean }) {
  if (!view.lines) return null;
  return (
    <figure
      className={`relative overflow-hidden rounded-2xl border border-line bg-surface-2 ${compact ? "px-4 py-3" : "px-5 py-6 sm:px-8"}`}
      aria-label="Extrait des paroles"
    >
      {!compact && <Quote aria-hidden size={64} className="pointer-events-none absolute -right-2 -top-3 rotate-12 text-accent/10" />}
      <div className={`relative space-y-1.5 ${compact ? "text-sm" : "text-lg sm:text-xl"}`}>
        {view.lines.map((parts, i) => (
          <motion.p
            key={i}
            initial={{ opacity: 0, x: -10, filter: "blur(4px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            transition={{ delay: compact ? 0 : 0.25 + i * 0.35, duration: 0.45 }}
            className="font-medium italic leading-snug"
          >
            {parts.map((p, k) =>
              p.hidden ? (
                view.revealed ? (
                  <motion.mark
                    key={k}
                    initial={{ backgroundColor: "rgba(220, 38, 38, 0)" }}
                    animate={{ backgroundColor: "rgba(220, 38, 38, 0.85)" }}
                    transition={{ delay: 0.3 + i * 0.1 }}
                    className="rounded px-1 not-italic text-white"
                  >
                    {p.text}
                  </motion.mark>
                ) : (
                  <span
                    key={k}
                    aria-label="mot caché"
                    className="mx-0.5 inline-block h-[0.9em] translate-y-[0.1em] rounded bg-accent/80 align-baseline"
                    style={{ width: `${Math.max(2, p.size ?? 4) * 0.55}em` }}
                  />
                )
              ) : (
                <span key={k}>{p.text}</span>
              ),
            )}
          </motion.p>
        ))}
      </div>
      {!view.revealed && !compact && (
        <figcaption className="relative mt-4 text-xs text-muted">Le titre et l&apos;artiste sont cachés. Le son passera à la révélation.</figcaption>
      )}
    </figure>
  );
}
