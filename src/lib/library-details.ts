import "server-only";
import { authAccount } from "./accounts";
import { artistTags, cachedArtistTags } from "./artist-styles";
import { GameError } from "./game";
import { getLibrary } from "./persons";
import type { ArtistTag } from "./styles";
import { artistCore, trackKey } from "./text";
import { cachedDetails, lookupDetails } from "./track-info";
import type { LibraryDetail } from "./types";

// Page Bibliothèque : pochettes, albums et styles de mes titres. Seulement ma propre bibliothèque.

/** Titres cherchés sur Deezer en une requête : la page en demande d'autres au fur et à mesure. */
export const DETAILS_BATCH = 12;
/** Artistes cherchés sur MusicBrainz en une requête (une toutes les 1,5 s, voir artist-styles.ts). */
export const ARTISTS_BATCH = 3;

type ArtistTags = Record<string, ArtistTag[]>;

export async function myLibraryDetails(token: string | null): Promise<{ details: Record<string, LibraryDetail>; artistTags: ArtistTags }> {
  const account = await authAccount(token);
  const lib = await getLibrary(account.id);
  const [details, tags] = await Promise.all([cachedDetails(lib), cachedArtistTags(lib.map((t) => t.artist))]);
  return { details, artistTags: Object.fromEntries(tags) };
}

export async function libraryDetails(token: string | null, body: { tracks?: unknown }): Promise<{ details: Record<string, LibraryDetail> }> {
  const account = await authAccount(token);
  const asked = Array.isArray(body.tracks) ? body.tracks : [];
  if (asked.length > DETAILS_BATCH) throw new GameError(400, `${DETAILS_BATCH} titres maximum à la fois.`);
  const wanted = new Set(
    asked
      .filter((t): t is { title: string; artist: string } => typeof t?.title === "string" && typeof t?.artist === "string")
      .map((t) => trackKey(t.title, t.artist)),
  );
  // Seulement des titres de ma bibliothèque (avec leur ID Deezer ou ISRC quand l'export les donne).
  const list = (await getLibrary(account.id)).filter((t) => wanted.has(trackKey(t.title, t.artist)));
  return { details: await lookupDetails(list) };
}

/** Styles MusicBrainz de quelques artistes de ma bibliothèque : { artists: ["Gojira", …] }. Clé : artistCore. */
export async function libraryArtistStyles(token: string | null, body: { artists?: unknown }): Promise<{ artistTags: ArtistTags }> {
  const account = await authAccount(token);
  const asked = Array.isArray(body.artists) ? body.artists.filter((a): a is string => typeof a === "string") : [];
  if (asked.length > ARTISTS_BATCH) throw new GameError(400, `${ARTISTS_BATCH} artistes maximum à la fois.`);
  const mine = new Map((await getLibrary(account.id)).map((t) => [artistCore(t.artist), t.artist]));
  const out: ArtistTags = {};
  for (const a of asked) {
    const core = artistCore(a);
    const name = mine.get(core);
    if (!name) continue; // seulement des artistes de ma bibliothèque
    const tags = await artistTags(name);
    if (tags) out[core] = tags;
  }
  return { artistTags: out };
}
