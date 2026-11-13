"use client";

import { Check, Palette } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { api } from "@/lib/client";
import { PROFILE_COLORS, TAGLINE_MAX } from "@/lib/profile-style";
import type { AccountView } from "@/lib/types";
import { ErrorText } from "../ui";

/**
 * Personnalisation : couleur du contour de la photo (visible partout dans le jeu) et phrase
 * d'accroche (affichée sous le pseudo dans le salon).
 */
export function ProfileStyle({ me, onChange }: { me: AccountView; onChange: () => void }) {
  const [tagline, setTagline] = useState(me.tagline ?? "");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const save = async (body: { color?: string | null; tagline?: string }) => {
    setError("");
    try {
      await api("/api/accounts/me/style", { method: "PATCH", body, account: true });
      onChange();
      if ("tagline" in body) {
        setSaved(true);
        setTimeout(() => setSaved(false), 1500);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Palette size={16} className="text-accent" /> Mon style
      </p>
      <div>
        <p className="mb-2 text-xs text-muted">Couleur du contour de ta photo, partout dans le jeu</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur du contour">
          <button
            type="button"
            role="radio"
            aria-checked={!me.color}
            onClick={() => save({ color: null })}
            className={`flex h-8 items-center rounded-full border px-3 text-xs ${!me.color ? "border-text text-text" : "border-line text-muted hover:text-text"}`}
          >
            Aucune
          </button>
          {PROFILE_COLORS.map((c) => {
            const on = me.color === c.hex;
            return (
              <motion.button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={c.label}
                title={c.label}
                whileTap={{ scale: 0.85 }}
                onClick={() => save({ color: c.hex })}
                className={`flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 ring-offset-surface ${on ? "ring-2 ring-text" : ""}`}
                style={{ background: c.hex }}
              >
                {on && <Check size={15} strokeWidth={3} className="text-black/70" />}
              </motion.button>
            );
          })}
        </div>
      </div>
      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void save({ tagline });
        }}
      >
        <label className="text-xs text-muted" htmlFor="tagline">
          Phrase d&apos;accroche, sous ton pseudo dans le salon
        </label>
        <div className="flex gap-2">
          <input
            id="tagline"
            className="input"
            maxLength={TAGLINE_MAX}
            placeholder="Ex. : « Metal ou rien », « Ici pour l'OST de Persona »"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
          />
          <button className="btn btn-ghost shrink-0" disabled={tagline === (me.tagline ?? "")}>
            {saved ? <Check size={16} className="text-good" /> : "Enregistrer"}
          </button>
        </div>
      </form>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
