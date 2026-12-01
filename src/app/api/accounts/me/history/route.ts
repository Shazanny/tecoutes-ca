import { authAccount } from "@/lib/accounts";
import { accountTokenOf, respond } from "@/lib/api";
import { myHistory } from "@/lib/game";

/** Mes 50 dernières parties terminées (tout y est déjà révélé). */
export async function GET(req: Request) {
  // Lu avant respond() : lire les en-têtes arrête le pré-rendu du build, et cet arrêt ne doit pas
  // être attrapé comme une erreur (voir /api/accounts/me/stats).
  const token = accountTokenOf(req);
  return respond(async () => ({ games: await myHistory((await authAccount(token)).id) }));
}
