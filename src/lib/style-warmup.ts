import "server-only";
import type { LibraryTrack } from "./import";
import { getLibraries } from "./persons";
import { artistCore } from "./text";
import { cacheKeyFor, cacheRowsFor, lookupDetails } from "./track-info";

// Analyse en avance des styles, pendant que le salon attend (filtre de style choisi). Pour chaque
// artiste des bibliothèques présentes, on cherche le style de 2 titres : c'est ce qu'il faut au
// tirage pour écarter tout un artiste hors style sans appeler Deezer (voir artistOffStyle, game.ts).

/** Titres cherchés par appel : environ 30 appels à Deezer, quelques secondes avec la limite de débit. */
const PER_STEP = 12;
/** Titres connus par artiste au-delà desquels l'artiste est considéré comme analysé. */
const ENOUGH = 2;

export async function warmLibraries(personIds: string[]): Promise<{ done: boolean; covered: number; artists: number }> {
  const libraries = await getLibraries(personIds);
  const all = [...libraries.values()].flat();
  const rows = await cacheRowsFor(all);
  // Par artiste : titres dont le style est connu (ou introuvables sur Deezer), et ceux à chercher.
  const groups = new Map<string, { known: number; todo: LibraryTrack[] }>();
  const seen = new Set<string>();
  for (const t of all) {
    const key = cacheKeyFor(t);
    if (seen.has(key)) continue;
    seen.add(key);
    const artist = artistCore(t.artist);
    const g = groups.get(artist) ?? { known: 0, todo: [] };
    const row = rows.get(key);
    if (row && (row.deezer_id === null || row.genres)) g.known++;
    else g.todo.push(t);
    groups.set(artist, g);
  }
  const open = [...groups.values()].filter((g) => g.known < ENOUGH && g.todo.length > 0);
  const artists = groups.size;
  if (open.length === 0) return { done: true, covered: artists, artists };

  // Les artistes jamais analysés d'abord, puis ceux qui ont le plus de titres (ils pèsent le plus
  // au tirage) ; un titre par artiste et par tour.
  open.sort((a, b) => a.known - b.known || b.todo.length - a.todo.length);
  const pick: LibraryTrack[] = [];
  for (let round = 0; pick.length < PER_STEP && round < ENOUGH; round++) {
    for (const g of open) {
      if (pick.length >= PER_STEP) break;
      if (g.known + round < ENOUGH && g.todo[round]) pick.push(g.todo[round]);
    }
  }
  await lookupDetails(pick);
  return { done: false, covered: artists - open.length, artists };
}
