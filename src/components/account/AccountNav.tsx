"use client";

import { ArrowLeft, History, Library, UserRound } from "lucide-react";
import Link from "next/link";
import { Logo } from "../ui";

/** En-tête commun des pages du compte (profil, bibliothèque, historique), avec les onglets pour passer de l'une à l'autre. */
export function AccountNav({ current, signedIn }: { current: "profil" | "bibliotheque" | "historique"; signedIn: boolean }) {
  const tab = (href: string, id: typeof current, label: string, icon: React.ReactNode) => (
    <Link
      href={href}
      aria-current={current === id ? "page" : undefined}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
        current === id ? "bg-accent text-white" : "text-muted hover:text-text"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link href="/" className="w-fit">
        <Logo />
      </Link>
      {signedIn && (
        <nav aria-label="Mon compte" className="order-last flex w-full justify-center rounded-lg border border-line bg-surface p-1 sm:order-none sm:w-auto">
          {tab("/profil", "profil", "Profil", <UserRound size={15} />)}
          {tab("/bibliotheque", "bibliotheque", "Bibliothèque", <Library size={15} />)}
          {tab("/historique", "historique", "Historique", <History size={15} />)}
        </nav>
      )}
      <Link href="/" className="flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft size={16} /> Accueil
      </Link>
    </div>
  );
}
