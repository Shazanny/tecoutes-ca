"use client";

import { motion } from "motion/react";
import type { GameTitle } from "@/lib/titles";
import type { RoomState } from "@/lib/types";
import { Avatar } from "../ui";
import { arcadeShadow, TONES } from "./ArcadeCallout";

/** Titres de la partie, après le podium : une carte par titre, qui arrivent l'une après l'autre. */
export function TitlesBoard({ state, titles }: { state: RoomState; titles: GameTitle[] }) {
  const playerOf = (id: string) => state.players.find((p) => p.id === id);
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === playerOf(id)?.personId);
  const nameOf = (id: string) => (id === state.me?.playerId ? "Toi" : (playerOf(id)?.pseudo ?? "?"));

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Les titres de la partie</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {titles.map((t, i) => {
          const tone = TONES[t.tone];
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 24, rotate: i % 2 ? 2 : -2, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
              transition={{ delay: 0.15 + i * 0.18, type: "spring", stiffness: 260, damping: 18 }}
              className="card relative flex items-center gap-4 overflow-hidden"
              style={{ borderColor: tone.fill }}
            >
              <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full blur-2xl" style={{ background: tone.glow }} />
              <motion.span
                aria-hidden
                className="text-4xl"
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.35 + i * 0.18, type: "spring", stiffness: 400, damping: 12 }}
              >
                {t.emoji}
              </motion.span>
              <div className="relative min-w-0 flex-1 space-y-1.5">
                <p
                  className="-skew-x-6 font-arcade text-xl leading-none sm:text-2xl"
                  style={{ color: tone.fill, WebkitTextStroke: "1px #000", textShadow: arcadeShadow(t.tone).split(", 0 12px")[0] }}
                >
                  {t.name}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {t.playerIds.map((id) => (
                    <span key={id} className="flex items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2.5 text-sm font-semibold">
                      <Avatar person={personOf(id)} size={24} />
                      {nameOf(id)}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-muted">{t.line}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
