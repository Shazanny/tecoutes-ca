// Stockage local dans des fichiers JSON (data/local-db). Utilisé quand Supabase
// n'est pas configuré : rien à installer, idéal pour jouer sur le réseau local.
// Rien n'est gardé en mémoire entre deux requêtes : chaque opération relit le fichier.

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { dataDir } from "../paths";
import type { AccountRow, CacheRow, LibraryFileRow, PickRow, PlayerRow, RoomPatch, RoomRow, Store, TrackRow, VoteRow } from "./types";

type Db = { rooms: RoomRow[]; players: PlayerRow[]; picks: PickRow[]; tracks: TrackRow[]; votes: VoteRow[] };

const DIR = dataDir("local-db");
const DB_FILE = join(DIR, "db.json");
const CACHE_FILE = join(DIR, "deezer-cache.json");

// Profils créés depuis le jeu : à part des parties, pour pouvoir vider data/local-db sans les perdre.
const ACCOUNTS_DIR = dataDir("accounts");
const ACCOUNTS_FILE = join(ACCOUNTS_DIR, "accounts.json");
const ID_RE = /^[a-z0-9-]{1,40}$/;

/** Chemin d'un fichier propre à un profil. L'identifiant est vérifié : jamais de « ../ ». */
function accountPath(kind: "libraries" | "avatars", id: string, ext = "") {
  if (!ID_RE.test(id)) throw new Error("Identifiant de profil invalide.");
  return join(ACCOUNTS_DIR, kind, id + ext);
}

// Verrou d'écriture partagé par toutes les routes du même processus.
const g = globalThis as unknown as { __qeLock?: Promise<unknown> };

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = g.__qeLock ?? Promise.resolve();
  const next = prev.then(fn, fn);
  g.__qeLock = next.catch(() => undefined);
  return next;
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(file: string, data: unknown) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data));
  try {
    await rename(tmp, file);
  } catch {
    // Windows refuse parfois le renommage si le fichier est ouvert ailleurs.
    await writeFile(file, JSON.stringify(data));
  }
}

const emptyDb = (): Db => ({ rooms: [], players: [], picks: [], tracks: [], votes: [] });

const read = () => readJson<Db>(DB_FILE, emptyDb());

function mutate<T>(fn: (db: Db) => T): Promise<T> {
  return withLock(async () => {
    const db = await read();
    const result = fn(db);
    await writeJson(DB_FILE, db);
    return result;
  });
}

const now = () => new Date().toISOString();

const readAccounts = () => readJson<AccountRow[]>(ACCOUNTS_FILE, []);

function mutateAccounts<T>(fn: (rows: AccountRow[]) => T): Promise<T> {
  return withLock(async () => {
    const rows = await readAccounts();
    const result = fn(rows);
    await writeJson(ACCOUNTS_FILE, rows);
    return result;
  });
}

function mutateLibrary(accountId: string, fn: (rows: LibraryFileRow[]) => LibraryFileRow[]): Promise<void> {
  const file = accountPath("libraries", accountId, ".json");
  return withLock(async () => {
    await writeJson(file, fn(await readJson<LibraryFileRow[]>(file, [])));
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
    }),

  listRecentRooms: async (since) => (await read()).rooms.filter((r) => r.updated_at >= since),
  deleteRoom: (id) =>
    mutate((db) => {
      db.rooms = db.rooms.filter((r) => r.id !== id);
      db.players = db.players.filter((r) => r.room_id !== id);
      db.picks = db.picks.filter((r) => r.room_id !== id);
      db.tracks = db.tracks.filter((r) => r.room_id !== id);
      db.votes = db.votes.filter((r) => r.room_id !== id);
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
    }),
  resetGame: (roomId) =>
    mutate((db) => {
      db.tracks = db.tracks.filter((t) => t.room_id !== roomId);
      db.votes = db.votes.filter((v) => v.room_id !== roomId);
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
    const cache = await readJson<Record<string, CacheRow>>(CACHE_FILE, {});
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
    return readJson<LibraryFileRow[]>(accountPath("libraries", accountId, ".json"), []);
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
};
