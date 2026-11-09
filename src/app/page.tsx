"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar, Logo } from "@/components/ui";
import { api, getToken } from "@/lib/client";
import type { OpenRoom, PublicPerson } from "@/lib/types";

export default function Home() {
  const router = useRouter();
  const [rooms, setRooms] = useState<OpenRoom[] | null>(null);
  const [persons, setPersons] = useState<PublicPerson[]>([]);
  const [code, setCode] = useState("");

  useEffect(() => {
    api<PublicPerson[]>("/api/persons").then(setPersons).catch(() => {});
    const load = () => api<OpenRoom[]>("/api/rooms").then(setRooms).catch(() => setRooms([]));
    void load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  const personOf = (id: string) => persons.find((p) => p.id === id);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <Logo />
        <h1 className="text-3xl font-bold tracking-tight">À qui est ce morceau ?</h1>
        <p className="text-muted">
          Un extrait passe, tout le monde devine dans la bibliothèque de qui il se trouve. Des points pour les bonnes réponses, un classement à la fin.
        </p>
      </header>

      <Link href="/creer" className="btn btn-primary w-full py-3 text-base">
        Créer un salon
      </Link>

      <section className="card space-y-3">
        <h2 className="font-semibold">Salons ouverts</h2>
        {rooms === null && <p className="text-sm text-muted">Chargement…</p>}
        {rooms?.length === 0 && <p className="text-sm text-muted">Aucun salon pour l&apos;instant. Crée le premier !</p>}
        <ul className="space-y-2">
          {rooms?.map((r) => (
            <li key={r.code} className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-3">
              <div className="flex -space-x-2">
                {r.persons.slice(0, 6).map((id) => (
                  <Avatar key={id} person={personOf(id)} size={32} />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">Salon de {r.hostPseudo}</p>
                <p className="text-xs text-muted">
                  Code <span className="font-mono text-text">{r.code}</span> · {r.playerCount} joueur{r.playerCount > 1 ? "s" : ""}
                </p>
              </div>
              <Link href={`/salon/${r.code}`} className="btn btn-ghost">
                {getToken(r.code) ? "Reprendre" : "Rejoindre"}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <form
        className="card flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) router.push(`/salon/${code.trim().toUpperCase()}`);
        }}
      >
        <div className="flex-1">
          <label className="label" htmlFor="code">
            Rejoindre avec un code
          </label>
          <input
            id="code"
            className="input font-mono uppercase tracking-widest"
            placeholder="ABCD"
            maxLength={4}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^a-z]/gi, ""))}
          />
        </div>
        <button className="btn btn-ghost" disabled={code.length < 4}>
          Rejoindre
        </button>
      </form>
    </main>
  );
}
