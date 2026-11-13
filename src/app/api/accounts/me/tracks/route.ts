import { accountTokenOf, bodyOf, respond } from "@/lib/api";
import { addTracks, removeTrack } from "@/lib/library-edit";

/** Ajoute des morceaux Deezer (choisis après une recherche ou un lien) à ma bibliothèque. */
export async function POST(req: Request) {
  const body = await bodyOf(req);
  return respond(() => addTracks(accountTokenOf(req), body));
}

/** Retire un titre de ma bibliothèque : { title, artist }. */
export async function DELETE(req: Request) {
  const body = await bodyOf(req);
  return respond(() => removeTrack(accountTokenOf(req), body));
}
