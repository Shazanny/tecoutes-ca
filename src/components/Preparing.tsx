"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { roomAction } from "@/lib/client";
import type { RoomState } from "@/lib/types";
import { Equalizer } from "./game/shared";
import { Avatar, ErrorText } from "./ui";

/**
 * Tirage des morceaux. Le navigateur de l'hôte enchaîne les étapes de préparation
 * (chaque étape dure quelques secondes côté serveur) ; les autres regardent la progression.
 */
export function Preparing({ state, refresh }: { state: RoomState; refresh: () => void }) {
  const isHost = state.me?.isHost ?? false;
  const running = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isHost || running.current) return;
    running.current = true;
    (async () => {
      try {
        for (let i = 0; i < 200; i++) {
          const res = await roomAction<{ done: boolean }>(state.code, "prepare");
          refresh();
          if (res.done) break;
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        running.current = false;
      }
    })();
  }, [isHost, state.code, refresh]);

  const prep = state.prep;
  const target = prep?.target ?? state.settings.tracksPerPerson;
  const people = state.presentPersons.filter((p) => state.candidates.includes(p.id));

  return (
    <section className="card mx-auto w-full max-w-lg space-y-4">
      <div>
        <h2 className="flex items-center gap-3 text-xl font-bold">
          <Equalizer /> Tirage des morceaux…
        </h2>
        <p className="text-sm text-muted">On pioche au hasard dans chaque bibliothèque et on vérifie que l&apos;extrait existe sur Deezer.</p>
      </div>
      <ul className="space-y-2">
        {people.map((p) => {
          const found = Math.min(prep?.found[p.id] ?? 0, target);
          const done = found >= target || prep?.exhausted.includes(p.id);
          return (
            <li key={p.id} className="flex items-center gap-3">
              <Avatar person={p} size={32} />
              <span className="w-24 truncate text-sm font-semibold">{p.name}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                <motion.span
                  className="block h-full rounded-full bg-accent"
                  initial={{ width: 0 }}
                  animate={{ width: `${(found / target) * 100}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 20 }}
                />
              </span>
              <span className={`w-10 text-right text-sm tabular-nums ${done ? "text-good" : "text-muted"}`}>
                {found}/{target}
              </span>
            </li>
          );
        })}
      </ul>
      <ErrorText>{error}</ErrorText>
      {error && isHost && (
        <button className="btn btn-ghost w-full" onClick={() => window.location.reload()}>
          Réessayer
        </button>
      )}
    </section>
  );
}
