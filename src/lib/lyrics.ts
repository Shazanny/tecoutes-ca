import "server-only";
import { fakeLyrics } from "./fake-deezer";
import { buildExcerpt } from "./lyrics-excerpt";
import { artistsMatch, primaryArtist, stripTitleNoise, titlesMatch } from "./text";
import type { LyricPart } from "./types";

// Paroles pour le mode difficile, via LRCLIB (https://lrclib.net) : base libre, sans clé ni compte.
// Appelée seulement depuis le serveur, comme Deezer.

type LrcRecord = {
  trackName?: string;
  artistName?: string;
  instrumental?: boolean;
  plainLyrics?: string | null;
};

// LRCLIB demande un User-Agent qui nomme l'application.
const HEADERS = { "user-agent": "QuiEcouteCa/1.0 (blind test entre amis)" };

/** null : rien trouvé (404). Erreur réseau ou serveur : exception, pour ne pas garder « pas de paroles » en cache. */
async function lrclib<T>(path: string, params: Record<string, string>): Promise<T | null> {
  const url = new URL(`https://lrclib.net/api/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`LRCLIB ${res.status}`);
  return (await res.json()) as T;
}

const usable = (r: LrcRecord | null | undefined): r is LrcRecord & { plainLyrics: string } =>
  Boolean(r && !r.instrumental && r.plainLyrics && r.plainLyrics.trim().length > 0);

/** Texte brut des paroles : correspondance exacte, puis recherche vérifiée (titre ET artiste). */
async function findLyrics(title: string, artist: string): Promise<string | null> {
  // Tests du moteur et simulation hors ligne : paroles inventées du catalogue fictif, sans réseau.
  if (process.env.QE_FAUX_DEEZER) {
    // QE_FAUX_LRCLIB=panne : LRCLIB injoignable (tests du moteur).
    if (process.env.QE_FAUX_LRCLIB === "panne") throw new Error("LRCLIB injoignable (simulé)");
    return fakeLyrics(title, artist);
  }
  const track_name = stripTitleNoise(title);
  const artist_name = primaryArtist(artist);
  const exact = await lrclib<LrcRecord>("get", { track_name, artist_name });
  if (usable(exact)) return exact.plainLyrics;
  const results = await lrclib<LrcRecord[]>("search", { track_name, artist_name });
  const hit = (results ?? []).find((r) => usable(r) && titlesMatch(title, r.trackName ?? "") && artistsMatch(artist, r.artistName ?? ""));
  return hit?.plainLyrics ?? null;
}

// Extraits déjà calculés, par morceau. Une promesse par morceau : deux PC qui demandent en même
// temps ne déclenchent qu'une recherche. Ce n'est pas un état de partie (juste un cache), et
// l'extrait est le même partout (graine = ID Deezer), donc rien ne casse si le cache est vide.
// `failed` : LRCLIB injoignable (rien n'est gardé en cache, on réessaiera).
type Lookup = { excerpt: LyricPart[][] | null; failed: boolean };
const g = globalThis as unknown as { __qeLyrics?: Map<number, Promise<Lookup>> };
const MAX_CACHED = 500;

function lookup(track: { deezer_id: number; title: string; artist: string }): Promise<Lookup> {
  const cache = (g.__qeLyrics ??= new Map());
  const hit = cache.get(track.deezer_id);
  if (hit) return hit;
  const promise = findLyrics(track.title, track.artist).then(
    (plain): Lookup => ({ excerpt: plain ? buildExcerpt(plain, track.title, track.artist, String(track.deezer_id)) : null, failed: false }),
    (): Lookup => {
      cache.delete(track.deezer_id);
      return { excerpt: null, failed: true };
    },
  );
  cache.set(track.deezer_id, promise);
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return promise;
}

/** Extrait des paroles, null sans paroles ou si LRCLIB ne répond pas (le son prend alors le relais). */
export async function lyricsExcerpt(track: { deezer_id: number; title: string; artist: string }): Promise<LyricPart[][] | null> {
  return (await lookup(track)).excerpt;
}

/** Le morceau a-t-il des paroles ? null : impossible de savoir, LRCLIB ne répond pas. */
export async function hasLyrics(track: { deezer_id: number; title: string; artist: string }): Promise<boolean | null> {
  const r = await lookup(track);
  return r.failed ? null : r.excerpt !== null;
}
