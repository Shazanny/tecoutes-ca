import "server-only";
import { artistKey, artistTags, cachedArtistTags } from "./artist-styles";
import type { LibraryTrack } from "./import";
import { getLibraries } from "./persons";
import { getStore } from "./store";
import { familiesFromTags } from "./styles";
import { artistCore } from "./text";
import { cacheKeyFor, lookupDetails } from "./track-info";

// Analyse en avance des styles, pendant que le salon attend (filtre de style choisi). Pour chaque
// artiste des bibliothèques présentes : ses styles MusicBrainz (une requête, valable pour tous ses
// titres) ; s'il n'y est pas, le style Deezer de 2 de ses albums, ce qu'il faut au tirage pour
// l'écarter s'il est hors style (voir artistOffStyle, game.ts).

/** Artistes cherchés sur MusicBrainz par appel (une requête toutes les 1,5 s, voir artist-styles.ts). */
const MB_PER_STEP = 3;
/** Titres cherchés sur Deezer par appel, pour les artistes inconnus de MusicBrainz. */
const DEEZER_PER_STEP = 12;
/** Titres connus par artiste au-delà desquels l'artiste est considéré comme analysé (secours Deezer). */
const ENOUGH = 2;

export async function warmLibraries(personIds: string[]): Promise<{ done: boolean; covered: number; artists: number }> {
  const libraries = await getLibraries(personIds);
  const all = [...libraries.values()].flat();
  const rows = await getStore().cacheGet([...new Set([...all.map(cacheKeyFor), ...all.map((t) => artistKey(t.artist))])]);
  const tags = await cachedArtistTags(
    all.map((t) => t.artist),
    rows,
  );

  // Par artiste : un nom à chercher, les titres dont le style d'album est connu, ceux à chercher.
  const groups = new Map<string, { name: string; known: number; todo: LibraryTrack[] }>();
  const seen = new Set<string>();
  for (const t of all) {
    const key = cacheKeyFor(t);
    if (seen.has(key)) continue;
    seen.add(key);
    const core = artistCore(t.artist);
    const g = groups.get(core) ?? { name: t.artist, known: 0, todo: [] };
    const row = rows.get(key);
    if (row && (row.deezer_id === null || row.genres)) g.known++;
    else g.todo.push(t);
    groups.set(core, g);
  }
  const artists = groups.size;
  const covered = (core: string, g: { known: number; todo: LibraryTrack[] }) =>
    familiesFromTags(tags.get(core)).length > 0 || g.known >= ENOUGH || g.todo.length === 0;

  // 1. MusicBrainz : les artistes jamais cherchés, ceux qui ont le plus de titres d'abord.
  const unasked = [...groups].filter(([core]) => !tags.has(core)).sort((a, b) => b[1].todo.length + b[1].known - (a[1].todo.length + a[1].known));
  if (unasked.length > 0) {
    for (const [core, g] of unasked.slice(0, MB_PER_STEP)) {
      const found = await artistTags(g.name);
      if (found) tags.set(core, found);
    }
    const left = [...groups].filter(([core, g]) => !covered(core, g)).length;
    return { done: false, covered: artists - left, artists };
  }

  // 2. Deezer, pour les artistes que MusicBrainz ne connaît pas : un titre par artiste et par tour.
  const open = [...groups].filter(([core, g]) => !covered(core, g)).map(([, g]) => g);
  if (open.length === 0) return { done: true, covered: artists, artists };
  open.sort((a, b) => a.known - b.known || b.todo.length - a.todo.length);
  const pick: LibraryTrack[] = [];
  for (let round = 0; pick.length < DEEZER_PER_STEP && round < ENOUGH; round++) {
    for (const g of open) {
      if (pick.length >= DEEZER_PER_STEP) break;
      if (g.known + round < ENOUGH && g.todo[round]) pick.push(g.todo[round]);
    }
  }
  await lookupDetails(pick);
  return { done: false, covered: artists - open.length, artists };
}
