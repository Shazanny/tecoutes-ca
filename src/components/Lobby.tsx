"use client";

import { Check, Crown, UserMinus, UserPlus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { api, roomAction } from "@/lib/client";
import type { PublicPerson, RoomState, Settings } from "@/lib/types";
import { PicksEditor } from "./PicksEditor";
import { SettingsForm } from "./SettingsForm";
import { Avatar, ErrorText, PlayerName } from "./ui";
import type { AudioEngine } from "./useAudio";

export function Lobby({ state, audio, refresh }: { state: RoomState; audio: AudioEngine; refresh: () => void }) {
  const me = state.me!;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [urls, setUrls] = useState<string[]>([]);
  const myPlayer = state.players.find((p) => p.id === me.playerId);
  const myPerson = state.presentPersons.find((p) => p.id === me.personId);
  const readyCount = state.players.filter((p) => p.ready).length;
  const isManual = myPerson?.libraryCount === 0;

  useEffect(() => {
    api<{ urls: string[] }>("/api/network").then((r) => setUrls(r.urls)).catch(() => {});
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    setBusy(true);
    try {
      await fn();
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Personnes présentes : l'hôte peut en ajouter ou retirer tant que la partie n'a pas commencé.
  const presentIds = state.presentPersons.map((p) => p.id);
  const [adding, setAdding] = useState(false);
  const [allPersons, setAllPersons] = useState<PublicPerson[] | null>(null);
  const absent = (allPersons ?? []).filter((p) => !presentIds.includes(p.id));
  const setPresence = (ids: string[]) => run(() => roomAction(state.code, "lobby", { presentPersons: ids }));
  const openAdding = () => {
    setAdding(true);
    // Liste relue à chaque ouverture : un profil vient peut-être d'être créé.
    api<PublicPerson[]>("/api/persons").then(setAllPersons, (e: Error) => setError(e.message));
  };

  const ready = async () => {
    await audio.unlock(); // dans le clic : débloque le son du navigateur
    await run(() => roomAction(state.code, "ready", { ready: true }));
  };

  // Copie locale pour que les réglages réagissent tout de suite chez l'hôte.
  const [draft, setDraft] = useState<Settings>(state.settings);
  const saveSettings = (settings: Settings) => {
    setDraft(settings);
    roomAction(state.code, "lobby", { settings }).then(refresh, (e: Error) => setError(e.message));
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <section className="card space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold">Dans le salon</h2>
            <span className="text-sm text-muted">
              {readyCount}/{state.players.length} prêt{readyCount > 1 ? "s" : ""}
            </span>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {state.presentPersons.map((person, i) => {
              const player = state.players.find((p) => p.personId === person.id);
              return (
                <motion.li
                  layout
                  key={person.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: i * 0.04 } }}
                  className={`flex items-center gap-3 rounded-lg border p-3 ${player ? "border-line bg-surface-2" : "border-dashed border-line"}`}>
                  <motion.span key={player ? "on" : "off"} initial={player ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 400, damping: 15 }}>
                    <Avatar person={person} size={44} dim={!player || player.absent} />
                  </motion.span>
                  <div className="min-w-0 flex-1">
                    {player ? (
                      <span className="flex flex-col leading-tight">
                        <PlayerName player={player} person={person} />
                        {person.tagline && !player.absent && <span className="truncate text-xs italic text-muted">« {person.tagline} »</span>}
                        {player.absent && <span className="text-xs text-muted">absent : sa place peut être reprise</span>}
                      </span>
                    ) : (
                      <span className="flex flex-col leading-tight">
                        <span className="font-semibold text-muted">{person.name}</span>
                        <span className="text-xs text-muted">pas encore connecté</span>
                      </span>
                    )}
                  </div>
                  {player?.isHost && (
                    <span className="flex items-center gap-1 rounded bg-surface px-1.5 py-0.5 text-xs text-muted" title="Hôte">
                      <Crown size={12} /> hôte
                    </span>
                  )}
                  <AnimatePresence>
                    {player?.ready && (
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="flex items-center gap-1 text-xs font-semibold text-good">
                        <Check size={14} strokeWidth={3} /> prêt
                      </motion.span>
                    )}
                  </AnimatePresence>
                  {me.isHost && player && !player.isHost && (
                    <button
                      className="text-muted hover:text-accent"
                      title={`Retirer ${player.pseudo}`}
                      onClick={() => run(() => roomAction(state.code, "kick", { playerId: player.id }))}
                    >
                      <X size={16} />
                    </button>
                  )}
                  {me.isHost && !player && (
                    <button
                      className="text-muted hover:text-accent disabled:opacity-30 disabled:hover:text-muted"
                      title={presentIds.length <= 2 ? "Il faut au moins deux personnes" : `${person.name} n'est pas là : retirer de la partie`}
                      aria-label={`Retirer ${person.name} de la partie`}
                      disabled={busy || presentIds.length <= 2}
                      onClick={() => setPresence(presentIds.filter((id) => id !== person.id))}
                    >
                      <UserMinus size={16} />
                    </button>
                  )}
                </motion.li>
              );
            })}
          </ul>
          {me.isHost && (
            <AnimatePresence initial={false} mode="wait">
              {adding ? (
                <motion.div
                  key="adding"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-2 overflow-hidden rounded-lg border border-line bg-surface-2 p-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">Ajouter à la partie</p>
                    <button className="text-muted hover:text-text" aria-label="Fermer" onClick={() => setAdding(false)}>
                      <X size={16} />
                    </button>
                  </div>
                  {!allPersons && <p className="text-sm text-muted">Chargement…</p>}
                  {allPersons && absent.length === 0 && <p className="text-sm text-muted">Tout le monde est déjà dans le salon.</p>}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {absent.map((p) => (
                      <motion.button
                        key={p.id}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        disabled={busy}
                        onClick={() => setPresence([...presentIds, p.id])}
                        className="flex items-center gap-2 rounded-lg border border-line bg-surface p-2 text-left hover:border-muted"
                      >
                        <Avatar person={p} size={32} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{p.name}</span>
                          <span className="block text-xs text-muted">{p.libraryCount > 0 ? `${p.libraryCount} titres` : "pas de bibliothèque"}</span>
                        </span>
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              ) : (
                <motion.button
                  key="add"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-1.5 text-sm text-muted hover:text-text"
                  onClick={openAdding}
                >
                  <UserPlus size={16} /> Ajouter quelqu&apos;un
                </motion.button>
              )}
            </AnimatePresence>
          )}
          {state.presentPersons.some((p) => p.libraryCount === 0 && !(state.pickCounts[p.id] > 0)) && (
            <p className="text-xs text-muted">
              Les personnes sans bibliothèque peuvent choisir leurs morceaux à la main une fois connectées.
            </p>
          )}
        </section>

        {state.notes.length > 0 && (
          <section className="card space-y-1 text-sm">
            {state.notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </section>
        )}

        {isManual && <PicksEditor state={state} needed={state.settings.tracksPerPerson} refresh={refresh} />}

        <section className="card space-y-4">
          <h2 className="font-semibold">Réglages {me.isHost ? "" : <span className="text-sm font-normal text-muted">(choisis par l&apos;hôte)</span>}</h2>
          <SettingsForm value={me.isHost ? draft : state.settings} onChange={saveSettings} persons={presentIds} disabled={!me.isHost} warmCode={me.isHost ? state.code : undefined} />
        </section>
      </div>

      <aside className="space-y-5">
        <section className="card space-y-3">
          {myPlayer?.ready && audio.unlocked ? (
            <p className="text-center font-semibold text-good">Tu es prêt, son activé</p>
          ) : (
            <>
              <motion.button
                className="btn btn-primary w-full py-3 text-base"
                onClick={ready}
                disabled={busy}
                animate={{ boxShadow: ["0 0 0 0 rgba(220,38,38,0.55)", "0 0 0 12px rgba(220,38,38,0)"] }}
                transition={{ duration: 1.6, repeat: Infinity }}
                whileTap={{ scale: 0.97 }}
              >
                Je suis prêt
              </motion.button>
              <p className="text-center text-xs text-muted">Active aussi le son de ce PC pour la partie.</p>
            </>
          )}
          {me.isHost ? (
            <>
              <button
                className={`btn w-full ${myPlayer?.ready ? "btn-primary py-3 text-base" : "btn-ghost"}`}
                disabled={busy || state.players.length === 0}
                onClick={() => run(() => roomAction(state.code, "start"))}
              >
                Lancer la partie
              </button>
              {readyCount < state.players.length && (
                <p className="text-center text-xs text-muted">Tout le monde n&apos;est pas prêt, tu peux lancer quand même.</p>
              )}
            </>
          ) : (
            <p className="text-center text-sm text-muted">L&apos;hôte lancera la partie.</p>
          )}
          <ErrorText>{error}</ErrorText>
        </section>

        <section className="card space-y-2">
          <h2 className="font-semibold">Inviter les autres</h2>
          <p className="text-sm text-muted">
            Sur le même réseau, ouvre une de ces adresses puis choisis le salon <span className="font-mono text-text">{state.code}</span> :
          </p>
          <ul className="space-y-1">
            {urls.map((u) => (
              <li key={u} className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-surface-2 px-2 py-1 text-xs">{u}</code>
                <button className="text-xs text-muted hover:text-text" onClick={() => navigator.clipboard?.writeText(`${u}/salon/${state.code}`)}>
                  Copier
                </button>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
