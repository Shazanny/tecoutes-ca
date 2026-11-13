import "server-only";
import { authAccount } from "./accounts";
import { statsView } from "./stats";
import { getStore } from "./store";
import type { PersonStatsView } from "./types";

/** Mes statistiques cumulées (page « Mon profil »), null tant que je n'ai fini aucune partie. */
export async function myStats(token: string | null): Promise<PersonStatsView | null> {
  const account = await authAccount(token);
  const [stats] = await getStore().getPersonStats([account.id]);
  return statsView(stats ?? null);
}
