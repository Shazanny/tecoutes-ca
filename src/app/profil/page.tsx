"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { AuthPanel } from "@/components/account/AuthPanel";
import { ProfileEditor } from "@/components/account/ProfileEditor";
import { Logo } from "@/components/ui";
import { useAccountSession } from "@/lib/client";

export default function ProfilePage() {
  const session = useAccountSession();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-8">
      <div className="flex items-center justify-between">
        <Link href="/" className="w-fit">
          <Logo />
        </Link>
        <Link href="/" className="flex items-center gap-1 text-sm text-muted hover:text-text">
          <ArrowLeft size={16} /> Accueil
        </Link>
      </div>
      {session ? (
        <ProfileEditor key={session.id} session={session} />
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-bold">Mon profil</h1>
            <p className="text-sm text-muted">Ta photo et tes musiques, pour jouer avec ta propre bibliothèque.</p>
          </div>
          <AuthPanel />
        </>
      )}
    </main>
  );
}
