// Stockage local dans des fichiers JSON (data/local-db). Utilisé quand Supabase
// n'est pas configuré : rien à installer, idéal pour jouer sur le réseau local.
// Rien n'est gardé en mémoire entre deux requêtes : chaque opération relit le fichier.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CacheRow, PickRow, PlayerRow, RoomPatch, RoomRow, Store, TrackRow, VoteRow } from "./types";

type Db = { rooms: RoomRow[]; players: PlayerRow[]; picks: PickRow[]; tracks: TrackRow[]; votes: VoteRow[] };

const DIR = join(process.cwd(), "data", "local-db");
const DB_FILE = join(DIR, "db.json");
const CACHE_FILE = join(DIR, "deezer-cache.json");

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
  await mkdir(DIR, { recursive: true });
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

function patchRoom(room: RoomRow, patch: RoomPatch) {
  Object.assign(room, patch, { updated_at: now() });
}

export const fileStore: Store = {
  kind: "local",

  createRoom: (row) => mutate((db) => void db.rooms.push(row)),
  getRoom: async (code) => (await read()).rooms.find((r) => r.code === code) ?? null,
  listOpenRooms: async (since) => (await read()).rooms.filter((r) => r.status === "lobby" && r.updated_at >= since),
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
};
