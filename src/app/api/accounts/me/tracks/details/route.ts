import { accountTokenOf, bodyOf, respond } from "@/lib/api";
import { libraryDetails, myLibraryDetails } from "@/lib/library-details";

/** Ce que l'on sait déjà de ma bibliothèque (pochettes, albums, styles), sans appeler Deezer. */
export async function GET(req: Request) {
  return respond(() => myLibraryDetails(accountTokenOf(req)));
}

/** Cherche sur Deezer pochette, album et styles de quelques titres : { tracks: [{ title, artist }] }. */
export async function POST(req: Request) {
  const body = await bodyOf(req);
  return respond(() => libraryDetails(accountTokenOf(req), body));
}
