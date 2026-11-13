import { accountTokenOf, respond } from "@/lib/api";
import { myStats } from "@/lib/my-stats";

/** Mes statistiques : parties, bonnes réponses, styles de mes morceaux, titres gagnés. */
export async function GET(req: Request) {
  return respond(async () => ({ stats: await myStats(accountTokenOf(req)) }));
}
