import { accountTokenOf, respond } from "@/lib/api";
import { findTracks } from "@/lib/library-edit";

/** Morceaux Deezer pour un lien (Deezer, Spotify, YouTube, Apple Music) ou une recherche : ?q=… */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return respond(async () => ({ results: await findTracks(accountTokenOf(req), q) }));
}
