import "server-only";
import { randomUUID } from "node:crypto";
import { authAccount } from "./accounts";
import { getTrack, searchTracks } from "./deezer";
import { GameError } from "./game";
import { splitYoutubeTitle, type LibraryTrack } from "./import";
import { parseMusicLink } from "./music-links";
import { builtinLibrary, computeLibraryCount, libraryKeys } from "./persons";
import { getStore, type LibraryFileRow } from "./store";
import { artistCore, trackKey } from "./text";
import type { TrackCandidate } from "./types";

// Gestion de sa bibliothèque titre par titre, sans réexporter un CSV complet :
// - ajouter un ou deux sons à partir d'un lien (Deezer, Spotify, YouTube, Apple Music) ou d'une recherche ;
// - retirer un titre (supprimé du fichier importé, ou masqué s'il vient de la bibliothèque d'origine).

/** Les ajouts un par un vont dans un fichier à part, repéré par son « encodage ». */
const MANUAL_NAME = "Ajouts à la main";
const MANUAL_ENCODING = "ajout manuel";
const MAX_MANUAL = 500;
const MAX_PER_ADD = 10;

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Lien court Deezer (link.deezer.com, deezer.page.link) : on suit les redirections une par une, et
 * seulement vers des adresses Deezer. Sans ça, un lien court qui redirige ailleurs ferait appeler au
 * serveur n'importe quelle adresse, y compris sur le réseau local (box, autre PC…).
 */
async function followDeezerShortLink(url: string): Promise<number | undefined> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    const link = parseMusicLink(current);
    if (link.kind === "deezer") return link.id;
    if (link.kind !== "deezer-short") return undefined;
    try {
      const res = await fetch(link.url, { redirect: "manual", signal: AbortSignal.timeout(6000) });
      const next = res.headers.get("location");
      if (!next) return undefined;
      current = new URL(next, link.url).toString();
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** Ce qu'on demande à Deezer pour un lien : l'ID exact (Deezer), sinon une recherche titre + artiste. */
async function lookupFor(input: string, followed = false): Promise<{ id?: number; query?: string }> {
  const link = parseMusicLink(input);
  switch (link.kind) {
    case "deezer":
      return { id: link.id };
    case "deezer-short": {
      if (followed) return {};
      return { id: await followDeezerShortLink(link.url) };
    }
    case "spotify": {
      // L'oEmbed de Spotify donne le titre, sans l'artiste : on propose les résultats Deezer.
      const o = await fetchJson<{ title?: string }>(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/track/${link.id}`)}`);
      return { query: o?.title };
    }
    case "youtube": {
      const o = await fetchJson<{ title?: string; author_name?: string }>(
        `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${link.id}`)}`,
      );
      if (!o?.title) return {};
      const split = splitYoutubeTitle(o.title);
      const channel = (o.author_name ?? "").replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/, "");
      return { query: split ? `${split.artist} ${split.title}` : `${channel} ${o.title}` };
    }
    case "apple": {
      const r = await fetchJson<{ results?: { wrapperType?: string; trackName?: string; artistName?: string }[] }>(`https://itunes.apple.com/lookup?id=${link.id}`);
      const t = r?.results?.find((x) => x.wrapperType === "track");
      return { query: t ? `${t.artistName ?? ""} ${t.trackName ?? ""}` : undefined };
    }
    case "search":
      return { query: link.query };
  }
}

/** Clés des titres visibles dans la bibliothèque d'un profil (titres d'origine retirés exclus). */
async function visibleKeys(account: { id: string; excluded?: string[] }) {
  const files = await getStore().listLibraryFiles(account.id);
  const excluded = new Set(account.excluded ?? []);
  const base = builtinLibrary(account.id).filter((t) => !excluded.has(trackKey(t.title, t.artist)));
  return { files, excluded, keys: libraryKeys([base, ...files.map((f) => f.tracks)].flat()) };
}

/**
 * Morceaux Deezer correspondant à un lien ou à une recherche, à confirmer avant l'ajout.
 * Un même morceau sort souvent sur plusieurs albums : on n'en garde qu'un. `owned` : déjà dans la bibliothèque.
 */
export async function findTracks(token: string | null, input: string): Promise<TrackCandidate[]> {
  const account = await authAccount(token);
  const { id, query } = await lookupFor(String(input ?? ""));
  let found;
  if (id) {
    const t = await getTrack(id);
    if (!t) throw new GameError(404, "Ce morceau n'a pas d'extrait sur Deezer : impossible de le jouer.");
    found = [t];
  } else {
    const q = (query ?? "").trim();
    if (q.length < 2) throw new GameError(400, "Lien non reconnu : colle un lien de morceau, ou écris le titre et l'artiste.");
    found = await searchTracks(q, 15);
  }
  const { keys } = await visibleKeys(account);
  const seen = new Set<string>();
  const out: TrackCandidate[] = [];
  for (const t of found) {
    const key = trackKey(t.title, t.artist);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ deezerId: t.id, title: t.title, artist: t.artist, cover: t.cover, owned: keys.has(key) || keys.has(`dz:${t.id}`) });
  }
  return out.slice(0, 8);
}

async function refreshCount(accountId: string) {
  await getStore().updateAccount(accountId, await computeLibraryCount(accountId));
}

/** Ajoute des morceaux Deezer à sa bibliothèque (fichier « Ajouts à la main »). */
export async function addTracks(token: string | null, body: { deezerIds?: unknown }): Promise<{ added: number; already: number }> {
  const account = await authAccount(token);
  const ids = Array.isArray(body.deezerIds) ? [...new Set(body.deezerIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
  if (ids.length === 0) throw new GameError(400, "Choisis au moins un morceau.");
  if (ids.length > MAX_PER_ADD) throw new GameError(400, `${MAX_PER_ADD} morceaux maximum à la fois : pour plus, importe un CSV.`);

  const store = getStore();
  // Déjà dans la bibliothèque visible (titres d'origine retirés exclus) : rien à ajouter.
  const { keys: known } = await visibleKeys(account);

  const fresh: LibraryTrack[] = [];
  const restored = new Set<string>(); // titres d'origine retirés, que cet ajout remet
  let already = 0;
  for (const id of ids) {
    const t = await getTrack(id);
    if (!t) continue;
    const key = trackKey(t.title, t.artist);
    restored.add(key);
    if (known.has(key) || known.has(`dz:${t.id}`)) {
      already++;
      continue;
    }
    known.add(key);
    fresh.push({ title: t.title, artist: t.artist, deezerId: t.id, ...(t.isrc ? { isrc: t.isrc } : {}) });
  }
  if (fresh.length + already === 0) throw new GameError(400, "Ces morceaux n'ont pas d'extrait sur Deezer.");

  if (fresh.length) {
    // Relu juste avant d'écrire : un autre ajout a pu passer pendant les appels à Deezer, et on ne
    // doit pas écraser ses morceaux avec une version lue au début de la requête.
    const manual = (await store.listLibraryFiles(account.id)).find((f) => f.report.encoding === MANUAL_ENCODING);
    const inManual = libraryKeys(manual?.tracks ?? []);
    const tracks = [...(manual?.tracks ?? []), ...fresh.filter((t) => !inManual.has(trackKey(t.title, t.artist)))];
    if (tracks.length > MAX_MANUAL) throw new GameError(400, `${MAX_MANUAL} ajouts à la main maximum : pour plus, importe un CSV.`);
    const row: LibraryFileRow = {
      id: manual?.id ?? randomUUID(),
      account_id: account.id,
      filename: manual?.filename ?? MANUAL_NAME,
      tracks,
      report: { encoding: MANUAL_ENCODING, rows: tracks.length, kept: tracks.length, skipped: {} },
      uploaded_at: new Date().toISOString(),
    };
    await store.saveLibraryFile(row);
  }
  // Liste des retraits relue elle aussi, pour ne pas effacer un retrait fait entre-temps.
  const current = (await store.getAccount(account.id))?.excluded ?? [];
  if (current.some((k) => restored.has(k))) await store.updateAccount(account.id, { excluded: current.filter((k) => !restored.has(k)) });
  await refreshCount(account.id);
  return { added: fresh.length, already };
}

/**
 * Retire un titre de sa bibliothèque : il disparaît des fichiers importés qui le contiennent, et
 * s'il vient de la bibliothèque d'origine (data/players), il est masqué (on peut le remettre).
 */
export async function removeTrack(token: string | null, body: { title?: unknown; artist?: unknown }) {
  const account = await authAccount(token);
  const title = typeof body.title === "string" ? body.title : "";
  const artist = typeof body.artist === "string" ? body.artist : "";
  if (!title) throw new GameError(400, "Morceau introuvable.");
  const key = trackKey(title, artist);
  const store = getStore();

  for (const f of await store.listLibraryFiles(account.id)) {
    const tracks = f.tracks.filter((t) => trackKey(t.title, t.artist) !== key);
    if (tracks.length === f.tracks.length) continue;
    if (tracks.length === 0) await store.deleteLibraryFile(account.id, f.id);
    else await store.saveLibraryFile({ ...f, tracks, report: { ...f.report, kept: tracks.length } });
  }
  if (builtinLibrary(account.id).some((t) => trackKey(t.title, t.artist) === key)) {
    // Relu : la liste a pu changer depuis le début de la requête.
    const excluded = new Set((await store.getAccount(account.id))?.excluded ?? []);
    excluded.add(key);
    await store.updateAccount(account.id, { excluded: [...excluded] });
  }
  await refreshCount(account.id);
}

const MAX_EXCLUDED_ARTISTS = 200;

/**
 * Exclut un artiste de mes parties, ou l'y remet : `{ artist, excluded }`. Ses titres restent dans
 * ma bibliothèque (et je reste propriétaire s'ils sont tirés chez quelqu'un d'autre).
 */
export async function setArtistExcluded(token: string | null, body: { artist?: unknown; excluded?: unknown }): Promise<{ excludedArtists: string[] }> {
  const account = await authAccount(token);
  const artist = typeof body.artist === "string" ? body.artist.trim().slice(0, 200) : "";
  if (!artist) throw new GameError(400, "Artiste introuvable.");
  const key = artistCore(artist);
  // Relu juste avant d'écrire, pour ne pas effacer un changement fait entre-temps.
  const current = (await getStore().getAccount(account.id))?.excluded_artists ?? [];
  const rest = current.filter((a) => artistCore(a) !== key);
  const next = body.excluded === false ? rest : [...rest, artist];
  if (next.length > MAX_EXCLUDED_ARTISTS) throw new GameError(400, `${MAX_EXCLUDED_ARTISTS} artistes exclus maximum.`);
  await getStore().updateAccount(account.id, { excluded_artists: next });
  return { excludedArtists: next };
}

/** Remet tous les titres d'origine retirés. */
export async function restoreTracks(token: string | null) {
  const account = await authAccount(token);
  await getStore().updateAccount(account.id, { excluded: [] });
  await refreshCount(account.id);
}
