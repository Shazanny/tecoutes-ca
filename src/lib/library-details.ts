import "server-only";
import { authAccount } from "./accounts";
import { GameError } from "./game";
import { getLibrary } from "./persons";
import { trackKey } from "./text";
import { cachedDetails, lookupDetails } from "./track-info";
import type { LibraryDetail } from "./types";

// Page Bibliothèque : pochettes, albums et styles de mes titres. Seulement ma propre bibliothèque.

/** Titres cherchés sur Deezer en une requête : la page en demande d'autres au fur et à mesure. */
export const DETAILS_BATCH = 12;

export async function myLibraryDetails(token: string | null): Promise<{ details: Record<string, LibraryDetail> }> {
  const account = await authAccount(token);
  return { details: await cachedDetails(await getLibrary(account.id)) };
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
