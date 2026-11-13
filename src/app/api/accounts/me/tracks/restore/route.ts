import { accountTokenOf, respond } from "@/lib/api";
import { restoreTracks } from "@/lib/library-edit";

/** Remet tous les titres d'origine retirés de ma bibliothèque. */
export async function POST(req: Request) {
  return respond(() => restoreTracks(accountTokenOf(req)));
}
