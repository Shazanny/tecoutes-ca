"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { getToken } from "@/lib/client";
import { COVER_BLUR, nextCoverStageAt } from "@/lib/cover-blur";

// Mode pochette : la vignette floue envoyée par le serveur, agrandie et floutée encore un peu.
// Elle est redemandée au tiers et aux deux tiers du chrono : le serveur envoie alors une vignette
// un peu plus grande, donc un peu plus nette. La vraie pochette n'arrive qu'à la révélation.

export type CoverState = "off" | "loading" | { trackId: string; src: string; stage: number };

export function useBlurredCover(opts: {
  code: string;
  trackId: string | undefined;
  startsAt: number | null;
  voteEndsAt: number | null;
  /** Mode pochette et vote en cours. */
  enabled: boolean;
  serverNow: () => number;
}): CoverState {
  const { code, trackId, startsAt, voteEndsAt, enabled, serverNow } = opts;
  const [view, setView] = useState<{ trackId: string; src: string; stage: number } | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    if (!enabled || !trackId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async (attempt: number): Promise<void> => {
      try {
        const token = getToken(code);
        const res = await fetch(`/api/rooms/${code}/cover`, {
          headers: token ? { "x-player-token": token } : {},
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(String(res.status));
        const stage = Number(res.headers.get("x-cover-stage") ?? 0);
        const forTrack = res.headers.get("x-track-id") ?? trackId;
        const src = URL.createObjectURL(await res.blob());
        if (cancelled) return URL.revokeObjectURL(src);
        urls.current.push(src);
        setView({ trackId: forTrack, src, stage });
        // Étape suivante : on redemande un peu après son début (le serveur décide de toute façon).
        const at = nextCoverStageAt(startsAt, voteEndsAt, stage);
        if (at !== null) timer = setTimeout(() => void load(0), Math.max(250, at - serverNow() + 200));
      } catch {
        if (!cancelled && attempt < 3) timer = setTimeout(() => void load(attempt + 1), 1500);
      }
    };
    void load(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [code, trackId, startsAt, voteEndsAt, enabled, serverNow]);

  // Les images en mémoire sont libérées à la fin (on garde la dernière tant qu'on l'affiche).
  useEffect(
    () => () => {
      for (const u of urls.current) URL.revokeObjectURL(u);
      urls.current = [];
    },
    [],
  );

  if (!enabled) return "off";
  return view && view.trackId === trackId ? view : "loading";
}

/** La pochette floue, au centre de l'écran de vote. */
export function BlurredCoverCard({ view }: { view: Exclude<CoverState, "off"> }) {
  const stage = view === "loading" ? 0 : view.stage;
  return (
    <figure className="relative mx-auto aspect-square w-full max-w-[16rem] overflow-hidden rounded-2xl border border-line bg-surface-2 shadow-lg sm:max-w-[18rem]">
      {view === "loading" ? (
        <div className="absolute inset-0 animate-pulse bg-surface-2" aria-hidden />
      ) : (
        <motion.img
          key={view.src}
          src={view.src}
          alt="Pochette de l'album, floutée"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ transform: "scale(1.3)" }}
          initial={{ opacity: 0.5, filter: `blur(${COVER_BLUR[Math.max(0, stage - 1)]}px) saturate(1.3)` }}
          animate={{ opacity: 1, filter: `blur(${COVER_BLUR[stage]}px) saturate(1.3)` }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        />
      )}
      <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-black/60 to-transparent pb-2 pt-6 text-xs font-semibold text-white">
        Netteté
        {[0, 1, 2].map((k) => (
          <span key={k} className={`h-1.5 w-5 rounded-full transition-colors ${k <= stage ? "bg-white" : "bg-white/30"}`} />
        ))}
      </figcaption>
    </figure>
  );
}
