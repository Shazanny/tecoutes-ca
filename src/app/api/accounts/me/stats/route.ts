import { accountTokenOf, respond } from "@/lib/api";
import { myStats } from "@/lib/my-stats";

/** Mes statistiques : parties, bonnes réponses, styles de mes morceaux, titres gagnés. */
export async function GET(req: Request) {
  // Lu avant respond() : lire les en-têtes arrête le pré-rendu du build (route GET seule), et cet
  // arrêt ne doit pas être attrapé comme une erreur (comme dans /api/network).
  const token = accountTokenOf(req);
  return respond(async () => ({ stats: await myStats(token) }));
}
