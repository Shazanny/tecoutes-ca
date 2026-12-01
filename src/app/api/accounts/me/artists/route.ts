import { accountTokenOf, bodyOf, respond } from "@/lib/api";
import { setArtistExcluded } from "@/lib/library-edit";

/** Exclut un artiste de mes parties, ou l'y remet : { artist, excluded: true | false }. */
export async function PATCH(req: Request) {
  const body = await bodyOf(req);
  return respond(() => setArtistExcluded(accountTokenOf(req), body));
}
