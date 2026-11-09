import "server-only";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { LibraryTrack } from "./import";
import { trackKey } from "./text";
import type { PublicPerson } from "./types";

// Le jeu ne lit jamais les CSV : seulement les JSON générés par `npm run normalize`.
const DATA = join(process.cwd(), "data");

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

export function getLibrary(personId: string): LibraryTrack[] {
  if (!/^[a-z0-9_-]+$/i.test(personId)) return [];
  return readJsonFile<LibraryTrack[]>(join(DATA, "generated", `${personId}.json`), []);
}

export function getPersons(): PublicPerson[] {
  const config = readJsonFile<PersonConfig[]>(join(DATA, "persons.json"), []);
  return config.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar ?? "/avatars/default.svg",
    libraryCount: getLibrary(p.id).length,
  }));
}

export function getPerson(id: string): PublicPerson | undefined {
  return getPersons().find((p) => p.id === id);
}

const keyIndexCache = new Map<string, { lib: LibraryTrack[]; keys: Set<string> }>();

/** Clés titre|artiste de la bibliothèque d'une personne (pour trouver les co-propriétaires). */
export function libraryKeys(personId: string): Set<string> {
  const lib = getLibrary(personId);
  const hit = keyIndexCache.get(personId);
  if (hit && hit.lib === lib) return hit.keys;
  const keys = new Set<string>();
  for (const t of lib) {
    keys.add(trackKey(t.title, t.artist));
    if (t.deezerId) keys.add(`dz:${t.deezerId}`);
    if (t.isrc) keys.add(`isrc:${t.isrc}`);
  }
  keyIndexCache.set(personId, { lib, keys });
  return keys;
}
