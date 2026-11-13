/* eslint-disable @next/next/no-img-element -- images locales et pochettes Deezer, pas besoin d'optimisation */
"use client";

import type { PublicPerson, PublicPlayer } from "@/lib/types";

export function Avatar({ person, size = 48, dim = false }: { person?: Pick<PublicPerson, "avatar" | "name" | "color">; size?: number; dim?: boolean }) {
  // Contour à la couleur choisie dans le profil : plus épais sur les grandes photos.
  const ring = person?.color ? Math.max(2, Math.round(size / 22)) : 0;
  return (
    <img
      src={person?.avatar ?? "/avatars/default.svg"}
      alt={person ? `Photo de ${person.name}` : ""}
      width={size}
      height={size}
      className={`shrink-0 rounded-full border border-line bg-surface-2 object-cover ${dim ? "opacity-40 grayscale" : ""}`}
      style={{
        width: size,
        height: size,
        ...(ring ? { borderColor: person!.color!, borderWidth: ring } : {}),
      }}
      onError={(e) => {
        e.currentTarget.src = "/avatars/default.svg";
      }}
    />
  );
}

export function Cover({ src, size = 96 }: { src: string | null; size?: number }) {
  if (!src) return <div className="shrink-0 rounded-lg bg-surface-2" style={{ width: size, height: size }} />;
  return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-lg object-cover" style={{ width: size, height: size }} />;
}

/** Pseudo, avec le prénom entre parenthèses en dessous s'il est différent. */
export function PlayerName({ player, person, className = "" }: { player: Pick<PublicPlayer, "pseudo">; person?: PublicPerson; className?: string }) {
  const showName = person && person.name.toLowerCase() !== player.pseudo.toLowerCase();
  return (
    <span className={`flex min-w-0 flex-col leading-tight ${className}`}>
      <span className="truncate font-semibold">{player.pseudo}</span>
      {showName && <span className="truncate text-xs text-muted">({person.name})</span>}
    </span>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full border border-line bg-surface-2 p-0.5 transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
      >
        <span className={`h-3.5 w-3.5 rounded-full bg-text transition-transform ${checked ? "translate-x-4" : ""}`} />
      </span>
      <span className="text-sm">
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function Stepper({ value, onChange, min, max }: { value: number; onChange: (v: number) => void; min: number; max: number }) {
  return (
    <div className="inline-flex items-center rounded-lg border border-line bg-surface-2">
      <button type="button" className="px-3 py-2 text-lg leading-none hover:text-accent disabled:opacity-30" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="Moins">
        −
      </button>
      <span className="w-10 text-center font-semibold tabular-nums">{value}</span>
      <button type="button" className="px-3 py-2 text-lg leading-none hover:text-accent disabled:opacity-30" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Plus">
        +
      </button>
    </div>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p className="rounded-lg border border-accent/50 bg-accent-soft px-3 py-2 text-sm text-text">{children}</p>;
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-sm text-white">
        ?
      </span>
      Qui écoute ça ?
    </span>
  );
}
