"use client";

import { AccountNav } from "@/components/account/AccountNav";
import { AuthPanel } from "@/components/account/AuthPanel";
import { HistoryPage } from "@/components/account/HistoryPage";
import { useAccountSession } from "@/lib/client";

export default function HistoriquePage() {
  const session = useAccountSession();
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8">
      <AccountNav current="historique" signedIn={Boolean(session)} />
      {session ? (
        <HistoryPage key={session.id} session={session} />
      ) : (
        <div className="mx-auto w-full max-w-2xl space-y-5">
          <div>
            <h1 className="text-2xl font-bold">Historique</h1>
            <p className="text-sm text-muted">Connecte-toi pour revoir tes parties.</p>
          </div>
          <AuthPanel />
        </div>
      )}
    </main>
  );
}
