"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { IdentityForm, identityPayload } from "@/components/IdentityForm";
import { SettingsForm } from "@/components/SettingsForm";
import { Avatar, ErrorText, Logo } from "@/components/ui";
import { api, getAccountSession, saveToken } from "@/lib/client";
import { DEFAULT_SETTINGS, type PublicPerson, type Settings } from "@/lib/types";

export default function CreateRoom() {
  const router = useRouter();
  const [persons, setPersons] = useState<PublicPerson[] | null>(null);
  const [present, setPresent] = useState<string[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [identity, setIdentity] = useState({ personId: "", pseudo: "", useName: true });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Next garde cette page en mémoire quand on part dans le salon (cacheComponents → <Activity>) :
  // sans ça, en revenant créer un autre salon, le bouton resterait bloqué sur « Création… ».
  // Les personnes cochées et les réglages, eux, restent : pratique pour recréer un salon.
  useLayoutEffect(() => {
    return () => {
      setBusy(false);
      setError("");
    };
  }, []);

  useEffect(() => {
    api<PublicPerson[]>("/api/persons")
      .then((list) => {
        setPersons(list);
        // Connecté à un profil : on le coche et on le choisit comme « Et toi ? ».
        const me = getAccountSession();
        if (me && list.some((p) => p.id === me.id)) {
          setPresent([me.id]);
          setIdentity((v) => ({ ...v, personId: me.id }));
        }
      })
      .catch(() => setError("Impossible de charger la liste des joueurs."));
  }, []);

  const toggle = (id: string) => {
    setPresent((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
    if (identity.personId === id) setIdentity((v) => ({ ...v, personId: "" }));
  };

  const presentPersons = (persons ?? []).filter((p) => present.includes(p.id));
  const canCreate = present.length >= 2 && present.includes(identity.personId) && !busy;

  async function create() {
    setBusy(true);
    setError("");
    try {
      const res = await api<{ code: string; token: string }>("/api/rooms", {
        body: { presentPersons: present, settings, ...identityPayload(identity, presentPersons) },
      });
      saveToken(res.code, res.token);
      router.push(`/salon/${res.code}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-8">
      <Link href="/" className="w-fit">
        <Logo />
      </Link>
      <h1 className="text-2xl font-bold">Nouveau salon</h1>

      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">1. Qui est là ?</h2>
          <p className="text-sm text-muted">On ne tire que les morceaux des personnes présentes.</p>
        </div>
        {!persons && !error && <p className="text-sm text-muted">Chargement…</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {persons?.map((p) => {
            const on = present.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(p.id)}
                className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${on ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-muted"}`}
              >
                <Avatar person={p} size={44} dim={!on} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="block text-xs text-muted">{p.libraryCount > 0 ? `${p.libraryCount} titres` : "pas de bibliothèque"}</span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <button type="button" className="text-muted underline-offset-2 hover:text-text hover:underline" onClick={() => setPresent((persons ?? []).map((p) => p.id))}>
            Tout le monde
          </button>
          <span className="text-line">·</span>
          <button type="button" className="text-muted underline-offset-2 hover:text-text hover:underline" onClick={() => setPresent([])}>
            Personne
          </button>
          <span className="ml-auto text-muted">
            Quelqu&apos;un manque ?{" "}
            <Link href="/profil" className="text-text underline-offset-2 hover:underline">
              Créer un profil
            </Link>
          </span>
        </div>
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold">2. Réglages</h2>
        <SettingsForm value={settings} onChange={setSettings} persons={present} />
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold">3. Et toi ?</h2>
        {presentPersons.length === 0 ? (
          <p className="text-sm text-muted">Sélectionne d&apos;abord les personnes présentes.</p>
        ) : (
          <IdentityForm persons={presentPersons} value={identity} onChange={setIdentity} />
        )}
      </section>

      <ErrorText>{error}</ErrorText>
      <button className="btn btn-primary w-full py-3 text-base" disabled={!canCreate} onClick={create}>
        {busy ? "Création…" : "Créer le salon"}
      </button>
      {present.length < 2 && <p className="-mt-3 text-center text-xs text-muted">Il faut au moins deux personnes présentes.</p>}
    </main>
  );
}
