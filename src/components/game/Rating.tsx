"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { roomAction } from "@/lib/client";
import type { RoomState, RoundView } from "@/lib/types";
import { Avatar } from "../ui";

type Value = 1 | -1 | null;

/**
 * Pouces sur le morceau en cours : j'aime / j'aime pas. Personne ne voit les pouces des autres avant
 * la révélation. Ils comptent pour les titres « Meilleurs goûts » et « Goûts de chiotte ».
 */
export function RateButtons({ state, round, size = "md" }: { state: RoomState; round: RoundView; size?: "sm" | "md" }) {
  // Choix local en attendant la réponse du serveur, rattaché au morceau : il disparaît à la manche suivante.
  const [local, setLocal] = useState<{ trackId: string; value: Value } | null>(null);
  const value: Value = local?.trackId === round.trackId ? local.value : round.myRating;
  const [busy, setBusy] = useState(false);

  const send = async (next: 1 | -1) => {
    const target: Value = value === next ? null : next;
    setLocal({ trackId: round.trackId, value: target });
    setBusy(true);
    try {
      await roomAction(state.code, "rate", { trackId: round.trackId, value: target ?? 0 });
    } catch {
      setLocal(null);
    } finally {
      setBusy(false);
    }
  };

  const icon = size === "sm" ? 16 : 18;
  const base = `flex items-center justify-center rounded-full border transition-colors ${size === "sm" ? "h-8 w-8" : "h-10 w-10"}`;
  return (
    <span className="inline-flex items-center gap-2" role="group" aria-label="Ton avis sur ce morceau">
      {([1, -1] as const).map((v) => {
        const on = value === v;
        const Icon = v === 1 ? ThumbsUp : ThumbsDown;
        return (
          <motion.button
            key={v}
            type="button"
            whileTap={{ scale: 0.85 }}
            animate={on ? { scale: [1, 1.25, 1] } : { scale: 1 }}
            transition={{ duration: 0.3 }}
            disabled={busy}
            aria-pressed={on}
            aria-label={v === 1 ? "J'aime ce morceau" : "Je n'aime pas ce morceau"}
            title={v === 1 ? "J'aime" : "J'aime pas"}
            onClick={() => send(v)}
            className={`${base} ${
              on ? (v === 1 ? "border-good bg-good/20 text-good" : "border-accent bg-accent-soft text-accent-hover") : "border-line bg-surface-2 text-muted hover:text-text"
            }`}
          >
            <Icon size={icon} />
          </motion.button>
        );
      })}
    </span>
  );
}

/** À la révélation : qui a aimé, qui n'a pas aimé. */
export function RatingSummary({ state, reveal, delay = 0 }: { state: RoomState; reveal: NonNullable<RoundView["reveal"]>; delay?: number }) {
  const personOfPlayer = (playerId: string) => {
    const player = state.players.find((p) => p.id === playerId);
    return state.presentPersons.find((p) => p.id === player?.personId);
  };
  const ups = reveal.ratings.filter((r) => r.value > 0);
  const downs = reveal.ratings.filter((r) => r.value < 0);
  if (ups.length + downs.length === 0) return null;
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay }}
        className="flex flex-wrap items-center justify-center gap-4 text-sm"
      >
        {[
          { list: ups, Icon: ThumbsUp, cls: "text-good" },
          { list: downs, Icon: ThumbsDown, cls: "text-accent-hover" },
        ]
          .filter((g) => g.list.length > 0)
          .map(({ list, Icon, cls }, i) => (
            <span key={i} className="flex items-center gap-2 rounded-full border border-line bg-surface-2 py-1 pl-3 pr-1.5">
              <Icon size={15} className={cls} />
              <span className="font-semibold tabular-nums">{list.length}</span>
              <span className="flex -space-x-2">
                {list.map((r) => (
                  <Avatar key={r.playerId} person={personOfPlayer(r.playerId)} size={24} />
                ))}
              </span>
            </span>
          ))}
      </motion.div>
    </AnimatePresence>
  );
}
