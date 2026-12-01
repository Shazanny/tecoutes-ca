// Stockage local dans des fichiers JSON (data/local-db). Utilisé quand Supabase
// n'est pas configuré : rien à installer, idéal pour jouer sur le réseau local.
// Rien n'est gardé en mémoire entre deux requêtes : chaque opération relit le fichier.

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { dataDir } from "../paths";
import type { AccountRow, CacheRow, GameRow, LibraryFileRow, PersonStats, PickRow, PlayerRow, RatingRow, RoomPatch, RoomRow, Store, TrackRow, VoteRow } from "./types";

/** `ratings` peut manquer dans un db.json d'une version précédente. */
type Db = { rooms: RoomRow[]; players: PlayerRow[]; picks: PickRow[]; tracks: TrackRow[]; votes: VoteRow[]; ratings?: RatingRow[] };

const DIR = dataDir("local-db");
const DB_FILE = join(DIR, "db.json");
const CACHE_FILE = join(DIR, "deezer-cache.json");

// Profils créés depuis le jeu : à part des parties, pour pouvoir vider data/local-db sans les perdre.
const ACCOUNTS_DIR = dataDir("accounts");
const ACCOUNTS_FILE = join(ACCOUNTS_DIR, "accounts.json");
// Statistiques cumulées : avec les profils, elles survivent quand on vide data/local-db.
const STATS_FILE = join(ACCOUNTS_DIR, "stats.json");
const GAMES_FILE = join(ACCOUNTS_DIR, "games.json");
/** Historique en fichier : les 500 dernières parties suffisent. */
const MAX_GAMES = 500;
const ID_RE = /^[a-z0-9-]{1,40}$/;

/** Chemin d'un fichier propre à un profil. L'identifiant est vérifié : jamais de « ../ ». */
function accountPath(kind: "libraries" | "avatars", id: string, ext = "") {
  if (!ID_RE.test(id)) throw new Error("Identifiant de profil invalide.");
  return join(ACCOUNTS_DIR, kind, id + ext);
}

// Verrou partagé par toutes les routes du même processus, pour les écritures ET les lectures.
// Les lectures y passent aussi : sous Windows, un fichier ouvert en lecture empêche de le remplacer
// par renommage (EPERM). Sans ça, avec les navigateurs qui lisent l'état en continu, presque chaque
// écriture finissait en écriture directe, et une lecture au même moment trouvait un fichier à moitié
// écrit : salon introuvable, joueur « retiré », 401… Avec le verrou, rien n'est lu pendant l'écriture.
// À l'intérieur du verrou, on lit avec les fonctions « brutes » (readDb…), sinon il s'attendrait lui-même.
const g = globalThis as unknown as { __qeLock?: Promise<unknown> };

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = g.__qeLock ?? Promise.resolve();
  const next = prev.then(fn, fn);
  g.__qeLock = next.catch(() => undefined);
  return next;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Lit un fichier JSON. Absent : `fallback`. Illisible (serveur coupé pendant une écriture…) :
 * `fallback` aussi pour les données jetables (parties, cache Deezer), mais une erreur pour les
 * profils : sinon l'écriture suivante remplacerait tous les profils par une liste vide.
 */
async function readJson<T>(file: string, fallback: T, ifBroken: "fallback" | "throw" = "fallback"): Promise<T> {
  let text: string;
  for (let attempt = 0; ; attempt++) {
    try {
      text = await readFile(file, "utf8");
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
      // Fichier bloqué un instant (antivirus, indexation Windows) : on réessaie.
      if (attempt >= 4) throw e;
      await sleep(20 * (attempt + 1));
    }
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    if (ifBroken === "fallback") return fallback;
    throw new Error(`${file} est illisible (JSON invalide) : restaure-le depuis une copie avant de relancer le jeu.`);
  }
}

async function writeJson(file: string, data: unknown) {
  await mkdir(dirname(file), { recursive: true });
  const text = JSON.stringify(data);
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, text);
  // Le renommage remplace le fichier d'un coup : jamais de fichier à moitié écrit. Un antivirus ou
  // l'indexation Windows peut le bloquer un instant : on réessaie avant l'écriture directe.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await rename(tmp, file);
      return;
    } catch {
      await sleep(20 * (attempt + 1));
    }
  }
  await writeFile(file, text);
  await rm(tmp, { force: true });
}

const emptyDb = (): Db => ({ rooms: [], players: [], picks: [], tracks: [], votes: [], ratings: [] });

const readDb = () => readJson<Db>(DB_FILE, emptyDb());
const read = () => withLock(readDb);

function mutate<T>(fn: (db: Db) => T): Promise<T> {
  return withLock(async () => {
    const db = await readDb();
    const result = fn(db);
    await writeJson(DB_FILE, db);
    return result;
  });
}

const now = () => new Date().toISOString();

const readAccountsRaw = () => readJson<AccountRow[]>(ACCOUNTS_FILE, [], "throw");
const readAccounts = () => withLock(readAccountsRaw);

function mutateAccounts<T>(fn: (rows: AccountRow[]) => T): Promise<T> {
  return withLock(async () => {
    const rows = await readAccountsRaw();
    const result = fn(rows);
    await writeJson(ACCOUNTS_FILE, rows);
    return result;
  });
}

const readLibraryRaw = (file: string) => readJson<LibraryFileRow[]>(file, [], "throw");

function mutateLibrary(accountId: string, fn: (rows: LibraryFileRow[]) => LibraryFileRow[]): Promise<void> {
  const file = accountPath("libraries", accountId, ".json");
  return withLock(async () => {
    await writeJson(file, fn(await readLibraryRaw(file)));
  });
}

function patchRoom(room: RoomRow, patch: RoomPatch) {
  Object.assign(room, patch, { updated_at: now() });
}

export const fileStore: Store = {
  kind: "local",

  createRoom: (row) => mutate((db) => void db.rooms.push(row)),
  getRoom: async (code) => (await read()).rooms.find((r) => r.code === code) ?? null,
  updateRoom: (id, patch) =>
    mutate((db) => {
      const room = db.rooms.find((r) => r.id === id);
      if (room) patchRoom(room, patch);
    }),
  transitionRoom: (id, from, patch) =>
    mutate((db) => {
      const room = db.rooms.find((r) => r.id === id);
      if (!room || room.status !== from) return false;
      patchRoom(room, patch);
      return true;
    }),
  deleteOldRooms: (before) =>
    mutate((db) => {
      const old = new Set(db.rooms.filter((r) => r.updated_at < before).map((r) => r.id));
      if (!old.size) return;
      db.rooms = db.rooms.filter((r) => !old.has(r.id));
      db.players = db.players.filter((r) => !old.has(r.room_id));
      db.picks = db.picks.filter((r) => !old.has(r.room_id));
      db.tracks = db.tracks.filter((r) => !old.has(r.room_id));
      db.votes = db.votes.filter((r) => !old.has(r.room_id));
      db.ratings = (db.ratings ?? []).filter((r) => !old.has(r.room_id));
    }),

  listRecentRooms: async (since) => (await read()).rooms.filter((r) => r.updated_at >= since),
  deleteRoom: (id) =>
    mutate((db) => {
      db.rooms = db.rooms.filter((r) => r.id !== id);
      db.players = db.players.filter((r) => r.room_id !== id);
      db.picks = db.picks.filter((r) => r.room_id !== id);
      db.tracks = db.tracks.filter((r) => r.room_id !== id);
      db.votes = db.votes.filter((r) => r.room_id !== id);
      db.ratings = (db.ratings ?? []).filter((r) => r.room_id !== id);
    }),

  listPlayers: async (roomId) => (await read()).players.filter((p) => p.room_id === roomId),
  getPlayerByToken: async (roomId, token) =>
    (await read()).players.find((p) => p.room_id === roomId && p.token === token) ?? null,
  insertPlayer: (row) =>
    mutate((db) => {
      if (db.players.some((p) => p.room_id === row.room_id && p.person_id === row.person_id)) return false;
      db.players.push(row);
      return true;
    }),
  updatePlayer: (id, patch) =>
    mutate((db) => {
      const p = db.players.find((x) => x.id === id);
      if (p) Object.assign(p, patch);
    }),
  deletePlayer: (id) =>
    mutate((db) => {
      db.players = db.players.filter((p) => p.id !== id);
      db.votes = db.votes.filter((v) => v.player_id !== id);
      db.ratings = (db.ratings ?? []).filter((r) => r.player_id !== id);
    }),
  touchPlayer: (id, at) =>
    mutate((db) => {
      const p = db.players.find((x) => x.id === id);
      if (p) p.seen_at = at;
    }),
  resumePlayer: (roomId, personId, staleBefore, patch) =>
    mutate((db) => {
      const p = db.players.find((x) => x.room_id === roomId && x.person_id === personId);
      if (!p || (p.seen_at ?? Date.parse(p.joined_at)) >= staleBefore) return false;
      Object.assign(p, patch);
      return true;
    }),

  listPicks: async (roomId) => (await read()).picks.filter((p) => p.room_id === roomId),
  insertPick: (row) =>
    mutate((db) => {
      if (db.picks.some((p) => p.room_id === row.room_id && p.person_id === row.person_id && p.deezer_id === row.deezer_id)) return false;
      db.picks.push(row);
      return true;
    }),
  deletePick: (roomId, id, personId) =>
    mutate((db) => {
      db.picks = db.picks.filter((p) => !(p.room_id === roomId && p.id === id && p.person_id === personId));
    }),

  listTracks: async (roomId) => (await read()).tracks.filter((t) => t.room_id === roomId),
  insertTrack: (row) =>
    mutate((db) => {
      const dup = db.tracks.some(
        (t) => t.room_id === row.room_id && (t.deezer_id === row.deezer_id || t.dedupe_key === row.dedupe_key),
      );
      if (dup) return false;
      db.tracks.push(row);
      return true;
    }),
  updateTrack: (id, patch) =>
    mutate((db) => {
      const t = db.tracks.find((x) => x.id === id);
      if (t) Object.assign(t, patch);
    }),
  transitionTrack: (id, from, patch) =>
    mutate((db) => {
      const t = db.tracks.find((x) => x.id === id);
      if (!t || t.status !== from) return false;
      Object.assign(t, patch);
      return true;
    }),
  shrinkVoteEnd: (id, expected, next) =>
    mutate((db) => {
      const t = db.tracks.find((x) => x.id === id);
      if (!t || t.vote_ends_at !== expected) return false;
      t.vote_ends_at = next;
      return true;
    }),
  deleteTracks: (ids) =>
    mutate((db) => {
      const set = new Set(ids);
      db.tracks = db.tracks.filter((t) => !set.has(t.id));
      db.votes = db.votes.filter((v) => !set.has(v.track_id));
      db.ratings = (db.ratings ?? []).filter((r) => !set.has(r.track_id));
    }),
  resetGame: (roomId) =>
    mutate((db) => {
      db.tracks = db.tracks.filter((t) => t.room_id !== roomId);
      db.votes = db.votes.filter((v) => v.room_id !== roomId);
      db.ratings = (db.ratings ?? []).filter((r) => r.room_id !== roomId);
    }),

  listVotes: async (roomId) => (await read()).votes.filter((v) => v.room_id === roomId),
  upsertVote: (row) =>
    mutate((db) => {
      const existing = db.votes.find((v) => v.track_id === row.track_id && v.player_id === row.player_id);
      if (existing) Object.assign(existing, { voted_person: row.voted_person, voted_at: row.voted_at });
      else db.votes.push(row);
    }),
  setVotePoints: (points) =>
    mutate((db) => {
      const byId = new Map(points.map((p) => [p.id, p.points]));
      for (const v of db.votes) if (byId.has(v.id)) v.points = byId.get(v.id)!;
    }),

  cacheGet: async (keys) => {
    const cache = await withLock(() => readJson<Record<string, CacheRow>>(CACHE_FILE, {}));
    const out = new Map<string, CacheRow>();
    for (const k of keys) if (cache[k]) out.set(k, cache[k]);
    return out;
  },
  cachePut: (rows) =>
    withLock(async () => {
      const cache = await readJson<Record<string, CacheRow>>(CACHE_FILE, {});
      for (const r of rows) cache[r.key] = r;
      await writeJson(CACHE_FILE, cache);
    }),

  listAccounts: readAccounts,
  getAccount: async (id) => (await readAccounts()).find((a) => a.id === id) ?? null,
  insertAccount: (row) =>
    mutateAccounts((rows) => {
      if (rows.some((a) => a.id === row.id)) return false;
      rows.push(row);
      return true;
    }),
  updateAccount: (id, patch) =>
    mutateAccounts((rows) => {
      const a = rows.find((x) => x.id === id);
      if (a) Object.assign(a, patch, { updated_at: now() });
    }),
  recordLoginAttempt: (id, at, since, keep) =>
    mutateAccounts((rows) => {
      const a = rows.find((x) => x.id === id);
      if (!a) return null;
      a.failed_logins = [...(a.failed_logins ?? []).filter((t) => t >= since), at].slice(-keep);
      return a.failed_logins;
    }),
  async deleteAccount(id) {
    await mutateAccounts((rows) => {
      const i = rows.findIndex((a) => a.id === id);
      if (i !== -1) rows.splice(i, 1);
    });
    await rm(accountPath("libraries", id, ".json"), { force: true });
    await rm(accountPath("avatars", id), { force: true });
  },

  listLibraryFiles: async (accountId) => {
    if (!ID_RE.test(accountId)) return [];
    return withLock(() => readLibraryRaw(accountPath("libraries", accountId, ".json")));
  },
  saveLibraryFile: (row) => mutateLibrary(row.account_id, (rows) => [...rows.filter((f) => f.id !== row.id), row]),
  deleteLibraryFile: (accountId, id) => mutateLibrary(accountId, (rows) => rows.filter((f) => f.id !== id)),

  async getAvatar(accountId) {
    if (!ID_RE.test(accountId)) return null;
    try {
      return new Uint8Array(await readFile(accountPath("avatars", accountId)));
    } catch {
      return null;
    }
  },
  async putAvatar(accountId, data) {
    const file = accountPath("avatars", accountId);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  },
  async deleteAvatar(accountId) {
    await rm(accountPath("avatars", accountId), { force: true });
  },

  listRatings: async (roomId) => ((await read()).ratings ?? []).filter((r) => r.room_id === roomId),
  setRating: (row) =>
    mutate((db) => {
      const ratings = (db.ratings ??= []);
      const existing = ratings.find((r) => r.track_id === row.track_id && r.player_id === row.player_id);
      if (existing) existing.value = row.value;
      else ratings.push(row);
    }),
  deleteRating: (trackId, playerId) =>
    mutate((db) => {
      db.ratings = (db.ratings ?? []).filter((r) => !(r.track_id === trackId && r.player_id === playerId));
    }),

  getPersonStats: async (personIds) => {
    const all = await withLock(() => readJson<Record<string, PersonStats>>(STATS_FILE, {}, "throw"));
    return personIds.map((id) => all[id]).filter((s): s is PersonStats => Boolean(s));
  },
  savePersonStats: (rows) =>
    withLock(async () => {
      const all = await readJson<Record<string, PersonStats>>(STATS_FILE, {}, "throw");
      for (const r of rows) all[r.person_id] = r;
      await writeJson(STATS_FILE, all);
    }),

  saveGame: (row) =>
    withLock(async () => {
      const all = (await readJson<GameRow[]>(GAMES_FILE, [], "throw")).filter((g) => g.id !== row.id);
      all.push(row);
      await writeJson(GAMES_FILE, all.slice(-MAX_GAMES));
    }),
  listGames: async (personId, limit) => {
    const all = await withLock(() => readJson<GameRow[]>(GAMES_FILE, [], "throw"));
    return all
      .filter((g) => g.persons.includes(personId))
      .sort((a, b) => b.finished_at.localeCompare(a.finished_at))
      .slice(0, limit);
  },
};
