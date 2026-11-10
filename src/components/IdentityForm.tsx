"use client";

import { useState } from "react";
import type { PublicPerson } from "@/lib/types";
import { Avatar } from "./ui";

export type Identity = { personId: string; pseudo: string };

/**
 * « Qui es-tu ? » : menu déroulant parmi les personnes présentes + pseudo.
 * L'option « Utiliser mon prénom » évite d'avoir à inventer un pseudo.
 */
export function IdentityForm({
  persons,
  taken = [],
  resumable = [],
  value,
  onChange,
}: {
  persons: PublicPerson[];
  taken?: string[];
  /** Personnes dont le joueur est absent : on peut reprendre leur place. */
  resumable?: string[];
  value: Identity & { useName: boolean };
  onChange: (v: Identity & { useName: boolean }) => void;
}) {
  const [touched, setTouched] = useState(false);
  const selected = persons.find((p) => p.id === value.personId);
  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="who">
          Qui es-tu ?
        </label>
        <div className="flex items-center gap-3">
          <Avatar person={selected} size={44} />
          <select
            id="who"
            className="input"
            value={value.personId}
            onChange={(e) => {
              const personId = e.target.value;
              const name = persons.find((p) => p.id === personId)?.name ?? "";
              onChange({ ...value, personId, pseudo: value.useName ? name : value.pseudo });
            }}
          >
            <option value="">Choisis ton prénom…</option>
            {persons.map((p) => (
              <option key={p.id} value={p.id} disabled={taken.includes(p.id)}>
                {p.name}
                {taken.includes(p.id) ? " (déjà pris)" : resumable.includes(p.id) ? " (absent : reprendre sa place)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="pseudo">
          Pseudo
        </label>
        <input
          id="pseudo"
          className="input"
          maxLength={24}
          placeholder={selected ? selected.name : "Ton pseudo"}
          value={value.useName ? (selected?.name ?? "") : value.pseudo}
          disabled={value.useName}
          onBlur={() => setTouched(true)}
          onChange={(e) => onChange({ ...value, pseudo: e.target.value })}
        />
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--color-accent)]"
            checked={value.useName}
            onChange={(e) => onChange({ ...value, useName: e.target.checked, pseudo: e.target.checked ? (selected?.name ?? "") : value.pseudo })}
          />
          Utiliser mon prénom comme pseudo
        </label>
        {touched && !value.useName && !value.pseudo.trim() && (
          <p className="mt-1 text-xs text-muted">Sans pseudo, ton prénom sera utilisé.</p>
        )}
      </div>
    </div>
  );
}

export function identityPayload(v: Identity & { useName: boolean }, persons: PublicPerson[]) {
  const name = persons.find((p) => p.id === v.personId)?.name ?? "";
  return { personId: v.personId, pseudo: v.useName ? name : v.pseudo.trim() || name };
}
