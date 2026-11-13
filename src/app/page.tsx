"use client";

import { BookOpen, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ProfileLink } from "@/components/account/ProfileLink";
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
  // Une partie lancée n'apparaît que s'il reste quelqu'un pour la rejoindre, ou si j'y suis déjà.
  const visible = rooms?.filter((r) => r.status === "lobby" || r.freePersons.length > 0 || getToken(r.code));

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <motion.header initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <ProfileLink persons={persons} />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">À qui est ce morceau ?</h1>
        <p className="text-muted">
          Un extrait passe, tout le monde devine dans la bibliothèque de qui il se trouve. Des points pour les bonnes réponses, un classement à la fin.
        </p>
        <Link href="/tuto" className="flex w-fit items-center gap-1.5 text-sm text-muted underline-offset-2 hover:text-text hover:underline">
          <BookOpen size={15} className="text-accent" /> Première fois ? Importe tes musiques en 2 minutes
        </Link>
      </motion.header>

      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 }} whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.98 }}>
        <Link href="/creer" className="btn btn-primary w-full py-3 text-base">
          <Plus size={18} /> Créer un salon
        </Link>
      </motion.div>

      <section className="card space-y-3">
        <h2 className="font-semibold">Salons ouverts</h2>
        {rooms === null && <p className="text-sm text-muted">Chargement…</p>}
        {visible?.length === 0 && <p className="text-sm text-muted">Aucun salon pour l&apos;instant. Crée le premier !</p>}
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
          {visible?.map((r) => (
            <motion.li
              layout
              key={r.code}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-3"
            >
              <div className="flex -space-x-2">
                {r.persons.slice(0, 6).map((id) => (
                  <Avatar key={id} person={personOf(id)} size={32} dim={r.status !== "lobby" && !r.freePersons.includes(id)} />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate text-sm font-semibold">
                  Salon de {r.hostPseudo}
                  {r.status !== "lobby" && (
                    <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-hover">
                      {r.round ? `En cours · manche ${r.round.index + 1} sur ${r.round.total}` : "Tirage en cours"}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted">
                  Code <span className="font-mono text-text">{r.code}</span> · {r.playerCount} joueur{r.playerCount > 1 ? "s" : ""}
                  {r.status !== "lobby" &&
                    r.freePersons.length > 0 &&
                    ` · peut encore rejoindre : ${r.freePersons.map((id) => personOf(id)?.name ?? id).join(", ")}`}
                </p>
              </div>
              <Link href={`/salon/${r.code}`} className="btn btn-ghost">
                {getToken(r.code) ? "Reprendre" : "Rejoindre"}
              </Link>
            </motion.li>
          ))}
          </AnimatePresence>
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
