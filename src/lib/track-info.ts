import "server-only";
import { artistTags } from "./artist-styles";
import { albumGenres, getTrack, resolveLibraryTrack, type DeezerTrack } from "./deezer";
import type { LibraryTrack } from "./import";
import { getStore, type CacheRow } from "./store";
import { trackKey } from "./text";
import { familiesFromTags, stylesOfGenres, type StyleId } from "./styles";
import type { LibraryDetail } from "./types";

// Correspondance Deezer d'un titre de bibliothèque (ID, pochette, album, styles), gardée dans le cache
// deezer_cache. Partagée par le tirage des parties et la page Bibliothèque : un titre affiché dans la
// bibliothèque est déjà trouvé au moment de la partie, et inversement.

/** Un titre introuvable est recherché de nouveau au bout d'une semaine (Deezer a pu l'ajouter). */
const CACHE_RETRY_MS = 7 * 24 * 3600_000;

const nowIso = () => new Date().toISOString();

export function cacheKeyFor(t: LibraryTrack): string {
  if (t.deezerId) return `id:${t.deezerId}`;
  if (t.isrc) return `isrc:${t.isrc}`;
  return `q:${trackKey(t.title, t.artist)}`;
}

/** Lignes du cache de toute une bibliothèque, en une seule lecture (clé : cacheKeyFor). */
export async function cacheRowsFor(lib: LibraryTrack[]): Promise<Map<string, CacheRow>> {
  return getStore().cacheGet([...new Set(lib.map(cacheKeyFor))]);
}

/**
 * Styles d'un album, gardés dans le cache sous « album:<id> » : plusieurs titres likés du même
 * album ne coûtent qu'un appel à Deezer. null : Deezer n'a pas répondu.
 */
async function albumGenresCached(albumId: number): Promise<string[] | null> {
  const key = `album:${albumId}`;
  const hit = (await getStore().cacheGet([key])).get(key);
  if (hit?.genres) return hit.genres;
  const genres = await albumGenres(albumId);
  if (genres === null) return null;
  await getStore().cachePut([{ key, deezer_id: null, title: "", artist: "", album: "", cover: null, genres, checked_at: nowIso() }]);
  return genres;
}

async function cached(t: LibraryTrack): Promise<CacheRow | undefined> {
  const key = cacheKeyFor(t);
  return (await getStore().cacheGet([key])).get(key);
}

function rowFor(key: string, t: LibraryTrack, track: DeezerTrack | null, genres: CacheRow["genres"]): CacheRow {
  return {
    key,
    deezer_id: track?.id ?? null,
    title: track?.title ?? t.title,
    artist: track?.artist ?? t.artist,
    album: track?.album ?? "",
    cover: track?.cover ?? null,
    ...(genres !== undefined ? { genres } : {}),
    checked_at: nowIso(),
  };
}

/** Correspondance Deezer avec cache, pour une partie. Vérifie toujours que l'extrait existe encore. */
export async function resolveWithCache(t: LibraryTrack): Promise<DeezerTrack | null> {
  const key = cacheKeyFor(t);
  const hit = await cached(t);
  if (hit) {
    const fresh = Date.now() - Date.parse(hit.checked_at) < CACHE_RETRY_MS;
    if (hit.deezer_id === null && fresh) return null;
    if (hit.deezer_id !== null) {
      const track = await getTrack(hit.deezer_id);
      if (track) return track;
    }
  }
  const track = await resolveLibraryTrack(t);
  // Les styles déjà trouvés restent, tant que c'est le même morceau Deezer.
  const genres = hit && track && hit.deezer_id === track.id ? hit.genres : undefined;
  await getStore().cachePut([rowFor(key, t, track, genres)]);
  return track;
}

/** Styles déjà connus d'un titre, sans appeler Deezer (undefined : pas encore cherchés). */
export function knownGenres(t: LibraryTrack, rows: Map<string, CacheRow>): string[] | undefined {
  const row = rows.get(cacheKeyFor(t));
  return row && row.deezer_id !== null ? (row.genres ?? undefined) : undefined;
}

/**
 * Styles de l'album d'un titre, gardés dans le cache. `track` : sa correspondance Deezer si on l'a déjà
 * (elle donne l'album, un appel de moins). null : Deezer n'a pas répondu, on ne sait pas.
 */
export async function genresFor(t: LibraryTrack, track?: DeezerTrack | null): Promise<string[] | null> {
  const key = cacheKeyFor(t);
  const hit = await cached(t);
  if (hit?.genres) return hit.genres;
  const id = track?.id ?? hit?.deezer_id ?? t.deezerId;
  if (!id) return null;
  const full = track?.albumId ? track : await getTrack(id);
  if (!full?.albumId) return null;
  const genres = await albumGenresCached(full.albumId);
  if (genres === null) return null;
  await getStore().cachePut([hit && hit.deezer_id === full.id ? { ...hit, genres } : rowFor(key, t, full, genres)]);
  return genres;
}

/**
 * Familles de styles d'un titre : celles de son artiste sur MusicBrainz, sinon le style Deezer de son
 * album. `track` : sa correspondance Deezer si on l'a déjà (un appel de moins).
 */
export async function trackStylesFor(t: LibraryTrack, track?: DeezerTrack | null): Promise<Set<StyleId>> {
  const fromArtist = familiesFromTags(await artistTags(t.artist));
  if (fromArtist.length > 0) return new Set(fromArtist);
  return stylesOfGenres(await genresFor(t, track));
}

function detailOf(row: CacheRow | undefined): LibraryDetail | null {
  if (!row) return null;
  if (row.deezer_id === null) return { found: false, cover: null, album: "", genres: [] };
  return { found: true, cover: row.cover, album: row.album, genres: row.genres ?? null };
}

/** Ce que le cache sait déjà des titres d'une bibliothèque (aucun appel à Deezer). Clé : titre|artiste. */
export async function cachedDetails(lib: LibraryTrack[]): Promise<Record<string, LibraryDetail>> {
  const rows = await getStore().cacheGet([...new Set(lib.map(cacheKeyFor))]);
  const out: Record<string, LibraryDetail> = {};
  for (const t of lib) {
    const d = detailOf(rows.get(cacheKeyFor(t)));
    if (d) out[trackKey(t.title, t.artist)] = d;
  }
  return out;
}

/**
 * Cherche sur Deezer pochette, album et styles de quelques titres (page Bibliothèque). Pas de
 * vérification de l'extrait ici : la partie le fera au moment de le jouer.
 */
export async function lookupDetails(list: LibraryTrack[]): Promise<Record<string, LibraryDetail>> {
  const out: Record<string, LibraryDetail> = {};
  await Promise.all(
    list.map(async (t) => {
      const key = cacheKeyFor(t);
      let hit = await cached(t);
      const stale = !hit || (hit.deezer_id === null && Date.now() - Date.parse(hit.checked_at) >= CACHE_RETRY_MS);
      if (stale) {
        const track = await resolveLibraryTrack(t);
        const genres = track?.albumId ? ((await albumGenresCached(track.albumId)) ?? undefined) : track ? undefined : [];
        hit = rowFor(key, t, track, genres);
        await getStore().cachePut([hit]);
      } else if (hit && hit.deezer_id !== null && !hit.genres) {
        const genres = await genresFor(t);
        if (genres) hit = { ...hit, genres };
      }
      const d = detailOf(hit);
      if (d) out[trackKey(t.title, t.artist)] = d;
    }),
  );
  return out;
}
