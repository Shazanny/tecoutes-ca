import "server-only";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./paths";
import { mergeTracks, type LibraryTrack } from "./import";
import { getStore, type AccountRow } from "./store";
import { trackKey } from "./text";
import type { PublicPerson } from "./types";

// Le jeu ne lit jamais les CSV : seulement les JSON générés par `npm run normalize`
// (profils d'origine) et les titres déjà convertis à l'import (profils créés dans le jeu).
const DATA = dataDir();
export const DEFAULT_AVATAR = "/avatars/default.svg";

type PersonConfig = { id: string; name: string; avatar: string | null };

// Petit cache de lecture des fichiers statiques (invalidé si le fichier change).
// Ce n'est pas de l'état de partie : ce sont des données en lecture seule.
const fileCache = new Map<string, { mtime: number; value: unknown }>();

function readJsonFile<T>(path: string, fallback: T): T {
  try {
    const mtime = statSync(path).mtimeMs;
    const hit = fileCache.get(path);
    if (hit && hit.mtime === mtime) return hit.value as T;
    const value = JSON.parse(readFileSync(path, "utf8")) as T;
    fileCache.set(path, { mtime, value });
    return value;
  } catch {
    return fallback;
  }
}

/** Personnes de data/persons.json. */
export function builtinPersons(): PersonConfig[] {
  return readJsonFile<PersonConfig[]>(join(DATA, "persons.json"), []);
}

/** Bibliothèque d'origine (data/generated), vide pour un profil créé dans le jeu. */
export function builtinLibrary(personId: string): LibraryTrack[] {
  if (!/^[a-z0-9_-]+$/i.test(personId)) return [];
  return readJsonFile<LibraryTrack[]>(join(DATA, "generated", `${personId}.json`), []);
}

export function avatarUrl(account: AccountRow | undefined, fallback: string | null): string {
  if (account?.avatar_type && account.avatar_version) return `/api/avatars/${account.id}?v=${account.avatar_version}`;
  return fallback ?? DEFAULT_AVATAR;
}

/** Bibliothèque d'origine sans les titres retirés depuis le jeu (bouton poubelle de « Ma bibliothèque »). */
export function withoutExcluded(lib: LibraryTrack[], excluded: string[] | undefined): LibraryTrack[] {
  if (!excluded?.length) return lib;
  const set = new Set(excluded);
  return lib.filter((t) => !set.has(trackKey(t.title, t.artist)));
}

/** Nombre de titres d'un profil après fusion (exports d'origine + imports − retraits), null sans import ni retrait. */
export async function computeLibraryCount(accountId: string): Promise<{ library_count: number | null; library_base: number }> {
  const [files, account] = await Promise.all([getStore().listLibraryFiles(accountId), getStore().getAccount(accountId)]);
  const base = builtinLibrary(accountId);
  const excluded = account?.excluded ?? [];
  const library_count =
    files.length || excluded.length ? mergeTracks([withoutExcluded(base, excluded), ...files.map((f) => f.tracks)]).tracks.length : null;
  return { library_count, library_base: base.length };
}

export async function getPersons(): Promise<PublicPerson[]> {
  const builtins = builtinPersons();
  const accounts = await getStore().listAccounts();
  // Export d'origine modifié depuis le dernier import (ajouté ou supprimé) : on recompte une fois.
  for (const a of accounts) {
    if (a.library_count !== null && a.library_base !== builtinLibrary(a.id).length) {
      const fresh = await computeLibraryCount(a.id);
      await getStore().updateAccount(a.id, fresh);
      Object.assign(a, fresh);
    }
  }
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const list: PublicPerson[] = builtins.map((p) => {
    const account = byId.get(p.id);
    return {
      id: p.id,
      name: p.name,
      avatar: avatarUrl(account, p.avatar),
      libraryCount: account?.library_count ?? builtinLibrary(p.id).length,
      hasAccount: Boolean(account),
      color: account?.color ?? null,
      tagline: account?.tagline ?? null,
    };
  });
  for (const a of accounts) {
    if (builtins.some((b) => b.id === a.id)) continue;
    list.push({
      id: a.id,
      name: a.name,
      avatar: avatarUrl(a, null),
      libraryCount: a.library_count ?? 0,
      hasAccount: true,
      color: a.color ?? null,
      tagline: a.tagline ?? null,
    });
  }
  return list;
}

/** Bibliothèque complète : exports d'origine + fichiers importés dans le jeu, sans doublons. */
export async function getLibrary(personId: string): Promise<LibraryTrack[]> {
  const [files, account] = await Promise.all([getStore().listLibraryFiles(personId), getStore().getAccount(personId)]);
  // Titres retirés depuis le jeu : jamais tirés, et ils ne font plus de leur ancien propriétaire un propriétaire.
  const base = withoutExcluded(builtinLibrary(personId), account?.excluded);
  if (files.length === 0) return base;
  return mergeTracks([base, ...files.map((f) => f.tracks)]).tracks;
}

/** Bibliothèques de plusieurs personnes, chargées une seule fois. */
export async function getLibraries(personIds: string[]): Promise<Map<string, LibraryTrack[]>> {
  const entries = await Promise.all(personIds.map(async (id) => [id, await getLibrary(id)] as const));
  return new Map(entries);
}

/** Clés titre|artiste (+ ID Deezer, ISRC) d'une bibliothèque, pour trouver les co-propriétaires. */
export function libraryKeys(lib: LibraryTrack[]): Set<string> {
  const keys = new Set<string>();
  for (const t of lib) {
    keys.add(trackKey(t.title, t.artist));
    if (t.deezerId) keys.add(`dz:${t.deezerId}`);
    if (t.isrc) keys.add(`isrc:${t.isrc}`);
  }
  return keys;
}
