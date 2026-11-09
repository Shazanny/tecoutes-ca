"use client";

import type { Settings } from "@/lib/types";
import { Stepper, Toggle } from "./ui";

export function SettingsForm({ value, onChange, disabled = false }: { value: Settings; onChange: (s: Settings) => void; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled} className="space-y-4 disabled:opacity-60">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm">Morceaux par personne</p>
          <p className="text-xs text-muted">Même nombre pour tout le monde, quelle que soit la taille de la bibliothèque.</p>
        </div>
        <Stepper value={value.tracksPerPerson} min={1} max={20} onChange={(n) => onChange({ ...value, tracksPerPerson: n })} />
      </div>
      <Toggle
        checked={value.showVoteCount}
        onChange={(v) => onChange({ ...value, showVoteCount: v })}
        label="Montrer qui a déjà voté"
        hint="Sinon, on voit seulement son propre vote jusqu'aux résultats."
      />
      <div>
        <p className="mb-2 text-sm">Son</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              ["all", "Sur chaque PC", "Synchronisé : l'extrait démarre en même temps partout."],
              ["host", "Seulement chez l'hôte", "Pratique dans la même pièce, pour éviter l'écho."],
            ] as const
          ).map(([mode, title, hint]) => (
            <label
              key={mode}
              className={`cursor-pointer rounded-lg border p-3 text-sm ${value.audioMode === mode ? "border-accent bg-accent-soft" : "border-line bg-surface-2"}`}
            >
              <input type="radio" name="audioMode" className="sr-only" checked={value.audioMode === mode} onChange={() => onChange({ ...value, audioMode: mode })} />
              <span className="block font-semibold">{title}</span>
              <span className="block text-xs text-muted">{hint}</span>
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
