"use client";

import { useEffect, useState } from "react";
import { api, ApiError, forgetAccountSession, type AccountSession } from "@/lib/client";
import type { AccountView } from "@/lib/types";

/** Mon profil (titres compris), rechargé après chaque changement avec `reload`. */
export function useMyAccount(session: AccountSession) {
  const [me, setMe] = useState<AccountView | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    api<AccountView>("/api/accounts/me", { account: true })
      .then(setMe)
      .catch((e: ApiError) => {
        if (e.status === 401) forgetAccountSession();
        else setError(e.message);
      });
  }, [session.token, version]);

  return { me, error, reload: () => setVersion((v) => v + 1) };
}
