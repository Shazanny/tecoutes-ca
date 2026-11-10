"use client";

import { UserMinus, UserPlus, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { api, roomAction } from "@/lib/client";
import type { PublicPerson, RoomState } from "@/lib/types";
import { Avatar, ErrorText } from "./ui";

/**
 * Personnes présentes, modifiables par l'hôte pendant la partie.
 * Une personne ajoutée peut rejoindre et voter (ses morceaux ne sont pas dans la partie en cours) ;
 * on ne peut retirer que quelqu'un qui n'est pas connecté.
 */
export function PresencePanel({ state, refresh, onClose }: { state: RoomState; refresh: () => void; onClose: () => void }) {
  const [all, setAll] = useState<PublicPerson[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const presentIds = state.presentPersons.map((p) => p.id);
  const absent = (all ?? []).filter((p) => !presentIds.includes(p.id));

  useEffect(() => {
    api<PublicPerson[]>("/api/persons").then(setAll, (e: Error) => setError(e.message));
  }, []);

  const save = async (ids: string[]) => {
    setBusy(true);
    setError("");
    try {
      await roomAction(state.code, "lobby", { presentPersons: ids });
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      className="card mx-auto w-full max-w-3xl space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Personnes de la partie</h2>
          <p className="text-sm text-muted">
            Une personne ajoutée peut rejoindre et voter dès la manche en cours. Ses morceaux ne sont pas dans cette partie.
          </p>
        </div>
        <button className="text-muted hover:text-text" aria-label="Fermer" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <ul className="grid gap-2 sm:grid-cols-2">
        {state.presentPersons.map((person) => {
          const player = state.players.find((p) => p.personId === person.id);
          return (
            <li key={person.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-2">
              <Avatar person={person} size={36} dim={!player} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{person.name}</span>
                <span className="block text-xs text-muted">{player ? `connecté · ${player.pseudo}` : "pas encore connecté"}</span>
              </span>
              {!player && (
                <button
                  className="text-muted hover:text-accent disabled:opacity-30"
                  aria-label={`Retirer ${person.name} de la partie`}
                  title={presentIds.length <= 2 ? "Il faut au moins deux personnes" : "Retirer de la partie"}
                  disabled={busy || presentIds.length <= 2}
                  onClick={() => save(presentIds.filter((id) => id !== person.id))}
                >
                  <UserMinus size={16} />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <UserPlus size={16} /> Ajouter
        </p>
        {!all && !error && <p className="text-sm text-muted">Chargement…</p>}
        {all && absent.length === 0 && <p className="text-sm text-muted">Tout le monde est déjà dans la partie.</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {absent.map((p) => (
            <button
              key={p.id}
              disabled={busy}
              onClick={() => save([...presentIds, p.id])}
              className="flex items-center gap-2 rounded-lg border border-line bg-surface p-2 text-left hover:border-muted"
            >
              <Avatar person={p} size={32} />
              <span className="truncate text-sm font-semibold">{p.name}</span>
            </button>
          ))}
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
    </motion.section>
  );
}
