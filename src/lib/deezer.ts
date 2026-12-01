import "server-only";
import type { LibraryTrack } from "./import";
import { fakeDeezer } from "./fake-deezer";
import { artistsMatch, stripTitleNoise, titlesMatch } from "./text";

// API publique Deezer (sans clé). Appelée uniquement depuis le serveur :
// elle n'envoie pas d'en-têtes CORS.

export type DeezerTrack = {
  id: number;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  preview: string;
  isrc?: string;
  /** Album Deezer : sert à trouver le style du morceau (un seul appel). */
  albumId?: number;
};

type RawTrack = {
  id: number;
  readable?: boolean;
  title: string;
  title_short?: string;
  isrc?: string;
  preview?: string;
  artist?: { name: string };
  album?: { id?: number; title: string; cover_medium?: string; cover_big?: string };
};

// Limite Deezer : 50 requêtes / 5 s. On reste en dessous avec une file d'attente
// partagée par le processus (pas un état de partie).
const g = globalThis as unknown as { __dzCalls?: number[] };

async function throttle() {
  const calls = (g.__dzCalls ??= []);
  for (;;) {
    const now = Date.now();
    while (calls.length && now - calls[0] > 5000) calls.shift();
    if (calls.length < 40) {
      calls.push(now);
      return;
    }
    await new Promise((r) => setTimeout(r, 5000 - (now - calls[0]) + 20));
  }
}

async function call<T>(path: string, params?: Record<string, string>): Promise<T | null> {
  // Tests du moteur et simulation hors ligne : catalogue fictif, sans réseau (voir fake-deezer.ts).
  if (process.env.QE_FAUX_DEEZER) {
    const res = fakeDeezer(path, params) as T & { error?: unknown };
    return res && typeof res === "object" && "error" in res && res.error ? null : res;
  }
  const url = new URL(`https://api.deezer.com/${path}`);
  for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
  for (let attempt = 0; attempt < 3; attempt++) {
    await throttle();
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
      if (!res.ok) return null;
      const json = (await res.json()) as T & { error?: { code?: number } };
      if (json && typeof json === "object" && "error" in json && json.error) {
        // 4 = quota dépassé : on patiente et on réessaie.
        if (json.error.code === 4) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        return null;
      }
      return json;
    } catch {
      if (attempt === 2) return null;
    }
  }
  return null;
}

function toTrack(raw: RawTrack | null | undefined): DeezerTrack | null {
  if (!raw || !raw.id || !raw.preview) return null;
  return {
    id: raw.id,
    title: raw.title_short || raw.title,
    artist: raw.artist?.name ?? "",
    album: raw.album?.title ?? "",
    cover: raw.album?.cover_big ?? raw.album?.cover_medium ?? null,
    preview: raw.preview,
    isrc: raw.isrc,
    ...(raw.album?.id ? { albumId: raw.album.id } : {}),
  };
}

/** Récupère un morceau par ID, avec un lien d'extrait frais (les liens expirent). */
export async function getTrack(id: number): Promise<DeezerTrack | null> {
  return toTrack(await call<RawTrack>(`track/${id}`));
}

export async function getTrackByIsrc(isrc: string): Promise<DeezerTrack | null> {
  return toTrack(await call<RawTrack>(`track/isrc:${encodeURIComponent(isrc)}`));
}

export async function searchTracks(q: string, limit = 25): Promise<DeezerTrack[]> {
  const res = await call<{ data?: RawTrack[] }>("search", { q, limit: String(limit) });
  return (res?.data ?? []).map(toTrack).filter((t): t is DeezerTrack => t !== null);
}

const quoteSafe = (s: string) => s.replace(/["“”]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Cherche un morceau par titre + artiste avec une correspondance souple
 * (accents, casse, ponctuation), en vérifiant le titre ET l'artiste.
 * Le filtre `artist:"…"` de Deezer ne renvoie plus rien de fiable : on cherche
 * `track:"titre" artiste`, puis "titre artiste" en texte libre.
 */
export async function findMatch(title: string, artist: string): Promise<DeezerTrack | null> {
  const t = quoteSafe(stripTitleNoise(title));
  const a = quoteSafe(artist);
  const queries = [`track:"${t}" ${a}`, `${t} ${a}`];
  for (const q of queries) {
    const results = await searchTracks(q, 15);
    const hit = results.find((r) => titlesMatch(title, r.title) && artistsMatch(artist, r.artist));
    if (hit) return hit;
  }
  return null;
}

/** Trouve l'équivalent Deezer d'un titre de bibliothèque : ID, puis ISRC, puis recherche. */
export async function resolveLibraryTrack(t: LibraryTrack): Promise<DeezerTrack | null> {
  if (t.deezerId) {
    const byId = await getTrack(t.deezerId);
    if (byId) return byId;
  }
  if (t.isrc) {
    const byIsrc = await getTrackByIsrc(t.isrc);
    if (byIsrc && artistsMatch(t.artist, byIsrc.artist)) return byIsrc;
  }
  return findMatch(t.title, t.artist);
}

/** Tous les styles d'un album (« Rap/Hip Hop », « Rap français »…), le principal en premier. null : Deezer n'a pas répondu. */
export async function albumGenres(albumId: number): Promise<string[] | null> {
  const album = await call<{ genres?: { data?: { name?: string }[] } }>(`album/${albumId}`);
  if (!album) return null;
  return (album.genres?.data ?? []).map((g) => g.name?.trim() ?? "").filter(Boolean);
}

/** Style de l'album d'un morceau (« Rap/Hip Hop », « Metal »…) : deux appels, le morceau puis son album. */
export async function trackGenre(id: number): Promise<string | null> {
  const raw = await call<RawTrack>(`track/${id}`);
  if (!raw?.album?.id) return null;
  return (await albumGenres(raw.album.id))?.[0] ?? null;
}
