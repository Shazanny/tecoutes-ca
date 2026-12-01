"use client";

import { AccountNav } from "@/components/account/AccountNav";
import { AuthPanel } from "@/components/account/AuthPanel";
import { LibraryPage } from "@/components/account/LibraryPage";
import { useAccountSession } from "@/lib/client";

export default function BibliothequePage() {
  const session = useAccountSession();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8">
      <AccountNav current="bibliotheque" signedIn={Boolean(session)} />
      {session ? (
        <LibraryPage key={session.id} session={session} />
      ) : (
        <div className="mx-auto w-full max-w-2xl space-y-5">
          <div>
            <h1 className="text-2xl font-bold">Ma bibliothèque</h1>
            <p className="text-sm text-muted">Connecte-toi pour voir et compléter tes musiques.</p>
          </div>
          <AuthPanel />
        </div>
      )}
    </main>
  );
}
