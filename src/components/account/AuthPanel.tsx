"use client";

import { Lock, LockOpen, UserPlus, UserRound } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { api, saveAccountSession } from "@/lib/client";
import type { PublicPerson } from "@/lib/types";
import { Avatar, ErrorText } from "../ui";

type Mode = "create" | "login";

/** Créer un profil (prénom + mot de passe, pas d'e-mail) ou se connecter à un profil existant. */
export function AuthPanel() {
  const [mode, setMode] = useState<Mode>("create");
  const [persons, setPersons] = useState<PublicPerson[] | null>(null);

  useEffect(() => {
    api<PublicPerson[]>("/api/persons")
      .then(setPersons)
      .catch(() => setPersons([]));
  }, []);

  return (
    <section className="card mx-auto w-full max-w-lg space-y-5">
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-2 p-1 text-sm font-semibold">
        {(
          [
            ["create", "Créer mon profil", UserPlus],
            ["login", "J'ai déjà un profil", UserRound],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`relative flex items-center justify-center gap-2 rounded-md px-3 py-2 transition-colors ${mode === m ? "text-text" : "text-muted hover:text-text"}`}
          >
            {mode === m && <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-md bg-surface" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
            <span className="relative flex items-center gap-2">
              <Icon size={16} /> {label}
            </span>
          </button>
        ))}
      </div>
      {mode === "create" ? <CreateForm /> : <LoginForm persons={persons} />}
    </section>
  );
}

function CreateForm() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          const res = await api<{ token: string }>("/api/accounts", { body: { name, password } });
          saveAccountSession(res.token);
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <p className="text-sm text-muted">
        Pas d&apos;e-mail : ton prénom et un mot de passe suffisent. Ensuite, tu ajoutes ta photo et tes musiques en CSV.
      </p>
      <div>
        <label className="label" htmlFor="new-name">
          Prénom
        </label>
        <input id="new-name" className="input" maxLength={24} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="new-password">
          Mot de passe
        </label>
        <input
          id="new-password"
          type="password"
          className="input"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="mt-1 text-xs text-muted">Au moins 6 caractères. Il sert à modifier ton profil depuis n&apos;importe quel PC.</p>
      </div>
      <ErrorText>{error}</ErrorText>
      <button className="btn btn-primary w-full py-3" disabled={busy || name.trim().length < 2 || password.length < 6}>
        {busy ? "Création…" : "Créer mon profil"}
      </button>
    </form>
  );
}

function LoginForm({ persons }: { persons: PublicPerson[] | null }) {
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = persons?.find((p) => p.id === id);
  // Profil d'origine sans mot de passe : la première connexion le choisit.
  const claim = selected && !selected.hasAccount;

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          const res = await api<{ token: string }>("/api/accounts/login", { body: { id, password } });
          saveAccountSession(res.token);
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <div>
        <p className="label">Qui es-tu ?</p>
        {!persons && <p className="text-sm text-muted">Chargement…</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {persons?.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={id === p.id}
              onClick={() => {
                setId(p.id);
                setError("");
              }}
              className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-colors ${id === p.id ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-muted"}`}
            >
              <Avatar person={p} size={36} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
              {p.hasAccount ? (
                <Lock size={13} className="shrink-0 text-muted" aria-label="Protégé par un mot de passe" />
              ) : (
                <LockOpen size={13} className="shrink-0 text-muted" aria-label="Pas encore de mot de passe" />
              )}
            </button>
          ))}
        </div>
      </div>
      {selected && (
        <motion.div key={selected.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          {claim && (
            <p className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-muted">
              Le profil de {selected.name} n&apos;a pas encore de mot de passe. Choisis-en un pour le protéger : ensuite, il faudra ce mot
              de passe pour le modifier.
            </p>
          )}
          <div>
            <label className="label" htmlFor="login-password">
              {claim ? "Choisis un mot de passe" : "Mot de passe"}
            </label>
            <input
              id="login-password"
              type="password"
              className="input"
              autoComplete={claim ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <ErrorText>{error}</ErrorText>
          <button className="btn btn-primary w-full py-3" disabled={busy || password.length < (claim ? 6 : 4)}>
            {busy ? "Connexion…" : claim ? "Protéger mon profil" : "Se connecter"}
          </button>
        </motion.div>
      )}
    </form>
  );
}
