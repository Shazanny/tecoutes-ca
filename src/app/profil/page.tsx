"use client";

import { AccountNav } from "@/components/account/AccountNav";
import { AuthPanel } from "@/components/account/AuthPanel";
import { ProfileEditor } from "@/components/account/ProfileEditor";
import { useAccountSession } from "@/lib/client";

export default function ProfilePage() {
  const session = useAccountSession();
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8">
      <AccountNav current="profil" signedIn={Boolean(session)} />
      {session ? (
        <ProfileEditor key={session.id} session={session} />
      ) : (
        <div className="mx-auto w-full max-w-2xl space-y-5">
          <div>
            <h1 className="text-2xl font-bold">Mon profil</h1>
            <p className="text-sm text-muted">Ta photo et tes musiques, pour jouer avec ta propre bibliothèque.</p>
          </div>
          <AuthPanel />
        </div>
      )}
    </main>
  );
}
