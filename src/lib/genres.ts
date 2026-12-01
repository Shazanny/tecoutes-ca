import "server-only";
import { artistTags } from "./artist-styles";
import { trackGenre } from "./deezer";
import { familiesFromTags, styleOf } from "./styles";

// Style d'un morceau, cherché à la révélation (affiché sous l'artiste, et compté dans les stats).
// D'abord la famille de l'artiste sur MusicBrainz (« Metal » pour Marilyn Manson), sinon le style
// Deezer de l'album. Jamais bloquant : au-delà de 2 s, la révélation part sans le style.

const TIMEOUT_MS = 2000;

async function lookup(deezerId: number, artist: string): Promise<string | null> {
  const families = familiesFromTags(await artistTags(artist).catch(() => null));
  if (families.length > 0) return styleOf(families[0]).label;
  return trackGenre(deezerId).catch(() => null);
}

export async function genreFor(deezerId: number, artist: string): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
  });
  try {
    return await Promise.race([lookup(deezerId, artist), late]);
  } finally {
    clearTimeout(timer);
  }
}
