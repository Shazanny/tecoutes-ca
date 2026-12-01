"use client";

import { useEffect, useState } from "react";
import { api, roomAction } from "@/lib/client";
import { STYLES, type StyleId } from "@/lib/styles";
import type { StyleOption } from "@/lib/types";

/**
 * Styles de la partie : « que du rap », « rock et metal »… Les familles sont classées d'après les
 * morceaux des personnes présentes (part de chaque style dans leurs bibliothèques, quand on la connaît).
 */
export function StylePicker({
  value,
  onChange,
  persons,
  disabled,
  warmCode,
}: {
  value: StyleId[];
  onChange: (v: StyleId[]) => void;
  persons: string[];
  disabled?: boolean;
  /** Code du salon, chez l'hôte seulement : analyse en avance des styles tant qu'un filtre est choisi. */
  warmCode?: string;
}) {
  const [options, setOptions] = useState<StyleOption[] | null>(null);
  const [warm, setWarm] = useState<{ covered: number; artists: number; done: boolean } | null>(null);
  const [round, setRound] = useState(0);
  const who = persons.join(",");
  const filtering = value.length > 0;

  useEffect(() => {
    if (!who) return;
    let live = true;
    api<StyleOption[]>(`/api/styles?persons=${encodeURIComponent(who)}`)
      .then((o) => live && setOptions(o))
      .catch(() => live && setOptions(null));
    return () => {
      live = false;
    };
  }, [who, round]);

  // Analyse en avance : chaque appel cherche le style d'une douzaine de titres. Elle s'arrête quand
  // tous les artistes sont connus, quand on retire le filtre ou quand on quitte le salon.
  useEffect(() => {
    if (!warmCode || !filtering || !who) return;
    let live = true;
    (async () => {
      for (let step = 1; live; step++) {
        try {
          const r = await roomAction<{ done: boolean; covered: number; artists: number }>(warmCode, "warm");
          if (!live) return;
          setWarm(r);
          if (step % 5 === 0 || r.done) setRound((n) => n + 1); // pourcentages à jour
          if (r.done) return;
        } catch {
          return; // partie lancée, salon fermé… : le tirage fera le reste
        }
        await new Promise((res) => setTimeout(res, 300));
      }
    })();
    return () => {
      live = false;
    };
  }, [warmCode, filtering, who]);

  const byId = new Map((options ?? []).map((o) => [o.id, o]));
  const anyKnown = (options ?? []).some((o) => o.tracks > 0);
  // Les styles les plus présents chez les joueurs d'abord ; ordre de la liste à égalité.
  const list = [...STYLES].sort((a, b) => (byId.get(b.id)?.tracks ?? 0) - (byId.get(a.id)?.tracks ?? 0));
  const toggle = (id: StyleId) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div>
      <p className="text-sm">Styles de la partie</p>
      <p className="mb-2 text-xs text-muted">
        {value.length === 0
          ? "Tous les styles. Choisis-en un ou plusieurs pour une partie « que du rap » ou « rock et metal »."
          : "Seulement des morceaux de ces styles (d'après l'album sur Deezer). Le tirage prend un peu plus de temps."}
        {anyKnown && " Pourcentages : part de chaque style dans vos bibliothèques, d'après les titres déjà analysés."}
      </p>
      {warmCode && filtering && warm && warm.artists > 0 && (
        <div className="mb-2 space-y-1 rounded-lg border border-line bg-surface-2 px-3 py-2">
          <p className="text-xs text-muted">
            {warm.done
              ? "Styles de tous les artistes connus : le tirage sera rapide."
              : `Analyse des styles en avance : ${warm.covered.toLocaleString("fr-FR")} artistes sur ${warm.artists.toLocaleString("fr-FR")}. Tu peux lancer quand tu veux, ça accélère juste le tirage.`}
          </p>
          <div className="h-1 overflow-hidden rounded-full bg-surface" aria-hidden>
            <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.round((warm.covered / warm.artists) * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Styles de la partie">
        <button
          type="button"
          aria-pressed={value.length === 0}
          disabled={disabled}
          onClick={() => onChange([])}
          className={`rounded-full border px-3 py-1 text-sm ${value.length === 0 ? "border-accent bg-accent-soft" : "border-line bg-surface-2 text-muted hover:text-text"}`}
        >
          Tous les styles
        </button>
        {list.map((s) => {
          const o = byId.get(s.id);
          const on = value.includes(s.id);
          const rare = anyKnown && !o?.tracks;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => toggle(s.id)}
              title={o?.tracks ? `${o.tracks} morceaux connus chez ${o.persons} personne${o.persons > 1 ? "s" : ""}` : "Pas encore vu dans vos bibliothèques"}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
                on ? "border-accent bg-accent-soft text-text" : `border-line bg-surface-2 hover:border-muted ${rare ? "text-muted opacity-70" : "text-text"}`
              }`}
            >
              <span aria-hidden>{s.emoji}</span>
              {s.label}
              {o && o.percent > 0 && <span className="text-xs tabular-nums text-muted">{o.percent} %</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
