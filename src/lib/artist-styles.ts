import "server-only";
import { fakeArtistTags } from "./fake-deezer";
import { getStore, type CacheRow } from "./store";
import { decodeTags, encodeTags, type ArtistTag } from "./styles";
import { artistCore, primaryArtist } from "./text";

// Styles d'un artiste sur MusicBrainz (https://musicbrainz.org), votés par la communauté : bien plus
// fiables que le style des albums Deezer. API publique sans clé ; une requête par seconde au plus,
// avec un User-Agent qui dit qui appelle. Une seule requête par artiste : la recherche renvoie déjà
// ses styles. Résultat gardé dans deezer_cache sous « mb:<artiste> ».
// MusicBrainz refuse souvent (503) quand il est chargé, même à ce rythme : un artiste refusé n'est
// pas gardé, le style de l'album Deezer sert en attendant, et on le redemandera plus tard.

const USER_AGENT = "QuiEcouteCa/1.0 (jeu de blind test entre amis)";
/** Un artiste introuvable est recherché de nouveau au bout de 30 jours (quelqu'un a pu l'ajouter). */
const RETRY_EMPTY_MS = 30 * 24 * 3600_000;

/** Une requête toutes les 1,5 s pour tout le processus (la limite officielle est 1 par seconde). */
const SPACING_MS = 1500;
const g = globalThis as unknown as { __mbNext?: number };
async function slot(extraWait = 0) {
  const now = Date.now();
  const at = Math.max(now, g.__mbNext ?? 0) + extraWait;
  g.__mbNext = at + SPACING_MS;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

type MbArtist = { name: string; score: number; tags?: { name: string; count: number }[] };

/** Styles MusicBrainz d'un artiste. [] : inconnu ou sans style ; null : MusicBrainz n'a pas répondu. */
export async function musicbrainzTags(artist: string): Promise<ArtistTag[] | null> {
  const name = primaryArtist(artist).replace(/["“”]/g, " ").trim();
  if (!name) return [];
  if (process.env.QE_FAUX_DEEZER) return fakeArtistTags(name);
  const url = `https://musicbrainz.org/ws/2/artist/?fmt=json&limit=5&query=${encodeURIComponent(`artist:"${name}"`)}`;
  let data: { artists?: MbArtist[] } | null = null;
  // 503 : MusicBrainz est chargé ou trouve qu'on l'appelle trop vite. On attend ce qu'il demande
  // (Retry-After, 5 s au plus), 3 essais en tout, puis on abandonne pour cette fois.
  let wait = 0;
  for (let attempt = 0; attempt < 3 && !data; attempt++) {
    await slot(wait);
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
      if (res.ok) data = (await res.json()) as { artists?: MbArtist[] };
      else if (res.status === 503 || res.status === 429) wait = Math.min(5, Number(res.headers.get("retry-after")) || 2) * 1000;
      else return null;
    } catch {
      wait = 1000; // réseau : on réessaie
    }
  }
  if (!data) return null;
  {
    // Même nom exactement (« Marilyn Manson » le groupe, pas « Marilyn Manson » la personne : le plus
    // voté des deux), et une recherche sûre d'elle.
    const core = artistCore(name);
    const votes = (a: MbArtist) => (a.tags ?? []).reduce((n, t) => n + Math.max(0, t.count), 0);
    const hit = (data.artists ?? []).filter((a) => a.score >= 90 && artistCore(a.name) === core).sort((a, b) => votes(b) - votes(a))[0];
    return hit ? (hit.tags ?? []).map((t) => ({ name: t.name, count: t.count })) : [];
  }
}

export const artistKey = (artist: string) => `mb:${artistCore(artist)}`;

/** Ce que le cache sait de ces artistes (aucun appel). Clé : artistCore. Absent : pas encore cherché. */
export async function cachedArtistTags(artists: string[], rows?: Map<string, CacheRow>): Promise<Map<string, ArtistTag[]>> {
  const keys = [...new Set(artists.map(artistKey))];
  const found = rows ?? (await getStore().cacheGet(keys));
  const out = new Map<string, ArtistTag[]>();
  for (const k of keys) {
    const row = found.get(k);
    if (row?.genres && (row.genres.length > 0 || Date.now() - Date.parse(row.checked_at) < RETRY_EMPTY_MS)) out.set(k.slice(3), decodeTags(row.genres));
  }
  return out;
}

/** Styles d'un artiste : le cache, sinon MusicBrainz (une seconde environ). null : pas de réponse. */
export async function artistTags(artist: string): Promise<ArtistTag[] | null> {
  const known = (await cachedArtistTags([artist])).get(artistCore(artist));
  if (known) return known;
  const tags = await musicbrainzTags(artist);
  if (tags === null) return null;
  await getStore().cachePut([
    { key: artistKey(artist), deezer_id: null, title: "", artist: primaryArtist(artist), album: "", cover: null, genres: encodeTags(tags), checked_at: new Date().toISOString() },
  ]);
  return tags;
}
