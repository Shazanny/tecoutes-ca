"use client";

import { VOTE_SECONDS_CHOICES, type Settings } from "@/lib/types";
import { StylePicker } from "./StylePicker";
import { Stepper, Toggle } from "./ui";

/** `persons` : personnes présentes, pour classer les styles d'après leurs morceaux. */
export function SettingsForm({
  value,
  onChange,
  persons,
  disabled = false,
  warmCode,
}: {
  value: Settings;
  onChange: (s: Settings) => void;
  persons: string[];
  disabled?: boolean;
  /** Code du salon chez l'hôte : analyse en avance des styles (voir StylePicker). */
  warmCode?: string;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-4 disabled:opacity-60">
      <div>
        <p className="mb-2 text-sm">Mode de jeu</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {(
            [
              ["audio", "Classique", "Un extrait de 30 s passe pendant le vote."],
              ["lyrics", "Difficile : les paroles", "Quelques lignes de paroles, titre et artiste cachés, seulement des morceaux avec paroles. Le son passe à la révélation."],
              ["cover", "Pochette floue", "La pochette de l'album, floutée, se précise pendant le vote. Elle devient nette et le son passe à la révélation."],
            ] as const
          ).map(([mode, title, hint]) => (
            <label
              key={mode}
              className={`cursor-pointer rounded-lg border p-3 text-sm ${value.mode === mode ? "border-accent bg-accent-soft" : "border-line bg-surface-2"}`}
            >
              <input type="radio" name="gameMode" className="sr-only" checked={value.mode === mode} onChange={() => onChange({ ...value, mode })} />
              <span className="block font-semibold">{title}</span>
              <span className="block text-xs text-muted">{hint}</span>
            </label>
          ))}
        </div>
      </div>
      <StylePicker value={value.styles ?? []} onChange={(styles) => onChange({ ...value, styles })} persons={persons} disabled={disabled} warmCode={warmCode} />
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm">Morceaux par personne</p>
          <p className="text-xs text-muted">Même nombre pour tout le monde, quelle que soit la taille de la bibliothèque.</p>
        </div>
        <Stepper value={value.tracksPerPerson} min={1} max={20} onChange={(n) => onChange({ ...value, tracksPerPerson: n })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm">Temps pour voter</p>
          <p className="text-xs text-muted">L&apos;extrait dure 30 s. Les résultats tombent plus tôt si tout le monde a voté.</p>
        </div>
        <div className="inline-flex overflow-hidden rounded-lg border border-line">
          {VOTE_SECONDS_CHOICES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange({ ...value, voteSeconds: s })}
              className={`px-3 py-2 text-sm font-semibold tabular-nums transition-colors ${value.voteSeconds === s ? "bg-accent text-white" : "bg-surface-2 text-muted hover:text-text"}`}
            >
              {s === 0 ? "∞" : `${s} s`}
            </button>
          ))}
        </div>
      </div>
      <Toggle
        checked={value.autoAdvance}
        onChange={(v) => onChange({ ...value, autoAdvance: v })}
        label="Enchaîner les manches automatiquement"
        hint="Réponse, puis classement, puis manche suivante, sans attendre l'hôte (il peut toujours accélérer)."
      />
      <Toggle
        checked={value.showVoteCount}
        onChange={(v) => onChange({ ...value, showVoteCount: v })}
        label="Montrer qui a déjà voté"
        hint="Sinon, on voit seulement son propre vote jusqu'aux résultats."
      />
      <Toggle
        checked={value.titles}
        onChange={(v) => onChange({ ...value, titles: v })}
        label="Titres de fin de partie"
        hint="Après le podium, un par un et animés : Oreille absolue, L'éclair, Goûts de chiotte…"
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
