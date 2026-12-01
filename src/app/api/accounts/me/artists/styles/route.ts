import { accountTokenOf, bodyOf, respond } from "@/lib/api";
import { libraryArtistStyles } from "@/lib/library-details";

/** Styles MusicBrainz de quelques artistes de ma bibliothèque : { artists: [...] } (3 au plus). */
export async function POST(req: Request) {
  const body = await bodyOf(req);
  return respond(() => libraryArtistStyles(accountTokenOf(req), body));
}
