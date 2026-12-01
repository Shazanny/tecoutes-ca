// Stockage local dans une base SQLite (module node:sqlite intégré à Node, sans dépendance) :
// data/accounts/qui-ecoute.sqlite (avec les profils, hors git). C'est le stockage par défaut quand
// Supabase n'est pas configuré.
//
// Pourquoi : le stockage par fichiers relit et réécrit tout db.json à chaque opération, sous un
// verrou global (une cinquantaine de lectures complètes par seconde à six joueurs). Ici, chaque
// requête ne lit que les lignes du salon, et chaque écriture est une vraie transaction : plus de
// fichier à moitié écrit, ni de renommage bloqué par Windows.
//
// Chaque ligne est gardée en JSON (colonne `data`), avec à côté les colonnes qui servent aux
// recherches et aux contraintes d'unicité. Les champs ajoutés au fil des versions (couleur du
// profil, titres retirés…) n'ont donc pas besoin de migration de schéma.
// Toutes les opérations sont synchrones : aucune autre requête ne peut s'intercaler au milieu.
//
// Au premier lancement, les données des fichiers JSON (data/local-db, data/accounts) sont importées
// dans la base. Les fichiers restent en place, intacts. QE_STORE=fichiers revient à l'ancien stockage.

import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { dataDir } from "../paths";
import type { AccountRow, CacheRow, GameRow, LibraryFileRow, PersonStats, PickRow, PlayerRow, RatingRow, RoomRow, Store, TrackRow, VoteRow } from "./types";

// Types minimaux de node:sqlite (les types de @types/node 20 ne le connaissent pas encore).
type SqlValue = string | number | bigint | null | Uint8Array;
type Statement = {
  run(...params: SqlValue[]): unknown;
  get(...params: SqlValue[]): Record<string, unknown> | undefined;
  all(...params: SqlValue[]): Record<string, unknown>[];
};
type Database = { exec(sql: string): void; prepare(sql: string): Statement; close(): void };
type SqliteModule = { DatabaseSync: new (path: string) => Database };

const SCHEMA = `
create table if not exists rooms (id text primary key, code text not null unique, status text not null, updated_at text not null, data text not null);
create index if not exists rooms_updated on rooms(updated_at);
create table if not exists players (id text primary key, room_id text not null, token text not null, person_id text not null, data text not null, unique (room_id, person_id));
create index if not exists players_room on players(room_id, token);
create table if not exists picks (id text primary key, room_id text not null, person_id text not null, deezer_id integer not null, data text not null, unique (room_id, person_id, deezer_id));
create table if not exists tracks (id text primary key, room_id text not null, deezer_id integer not null, dedupe_key text not null, data text not null, unique (room_id, deezer_id), unique (room_id, dedupe_key));
create table if not exists votes (id text primary key, room_id text not null, track_id text not null, player_id text not null, data text not null, unique (track_id, player_id));
create index if not exists votes_room on votes(room_id);
create table if not exists ratings (id text primary key, room_id text not null, track_id text not null, player_id text not null, data text not null, unique (track_id, player_id));
create index if not exists ratings_room on ratings(room_id);
create table if not exists deezer_cache (key text primary key, data text not null);
create table if not exists accounts (id text primary key, data text not null);
create table if not exists library_files (id text primary key, account_id text not null, data text not null);
create index if not exists library_account on library_files(account_id);
create table if not exists avatars (account_id text primary key, bytes blob not null);
create table if not exists person_stats (person_id text primary key, data text not null);
create table if not exists games (id text primary key, finished_at text not null, persons text not null, data text not null);
create index if not exists games_finished on games(finished_at);
`;

const now = () => new Date().toISOString();
const isUnique = (e: unknown) => String((e as Error)?.message ?? "").includes("UNIQUE constraint failed");
const json = (v: unknown) => JSON.stringify(v);

/** Le stockage SQLite, plus de quoi fermer la base (tests, outils). */
export type SqliteStore = Store & { close(): void };

/** Crée (ou ouvre) une base SQLite au chemin donné et renvoie le stockage correspondant. */
export function createSqliteStore(file: string, sqlite: SqliteModule = loadSqlite()): SqliteStore {
  const fresh = file === ":memory:" || !existsSync(file);
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new sqlite.DatabaseSync(file);
  db.exec("pragma journal_mode = wal; pragma synchronous = normal; pragma busy_timeout = 5000;");
  db.exec(SCHEMA);

  const cache = new Map<string, Statement>();
  const q = (sql: string) => {
    let st = cache.get(sql);
    if (!st) cache.set(sql, (st = db.prepare(sql)));
    return st;
  };
  const one = <T>(sql: string, ...p: SqlValue[]) => {
    const r = q(sql).get(...p);
    return r ? (JSON.parse(r.data as string) as T) : null;
  };
  const many = <T>(sql: string, ...p: SqlValue[]) => q(sql).all(...p).map((r) => JSON.parse(r.data as string) as T);
  const tx = <T>(fn: () => T): T => {
    db.exec("begin immediate");
    try {
      const out = fn();
      db.exec("commit");
      return out;
    } catch (e) {
      db.exec("rollback");
      throw e;
    }
  };
  const inList = (n: number) => Array.from({ length: n }, () => "?").join(",");

  const putRoom = (r: RoomRow) => q("update rooms set code = ?, status = ?, updated_at = ?, data = ? where id = ?").run(r.code, r.status, r.updated_at, json(r), r.id);
  const putPlayer = (p: PlayerRow) => q("update players set token = ?, data = ? where id = ?").run(p.token, json(p), p.id);
  const putTrack = (t: TrackRow) => q("update tracks set data = ? where id = ?").run(json(t), t.id);
  const removeRooms = (ids: string[]) => {
    for (const id of ids) {
      for (const table of ["players", "picks", "tracks", "votes", "ratings"]) q(`delete from ${table} where room_id = ?`).run(id);
      q("delete from rooms where id = ?").run(id);
    }
  };

  if (fresh) importJsonFiles(db, q);

  const store: SqliteStore = {
    kind: "local",
    close: () => db.close(),

    async createRoom(row) {
      q("insert into rooms (id, code, status, updated_at, data) values (?, ?, ?, ?, ?)").run(row.id, row.code, row.status, row.updated_at, json(row));
    },
    getRoom: async (code) => one<RoomRow>("select data from rooms where code = ?", code),
    async updateRoom(id, patch) {
      tx(() => {
        const room = one<RoomRow>("select data from rooms where id = ?", id);
        if (room) putRoom(Object.assign(room, patch, { updated_at: now() }));
      });
    },
    transitionRoom: async (id, from, patch) =>
      tx(() => {
        const room = one<RoomRow>("select data from rooms where id = ?", id);
        if (!room || room.status !== from) return false;
        putRoom(Object.assign(room, patch, { updated_at: now() }));
        return true;
      }),
    async deleteOldRooms(before) {
      tx(() => removeRooms(q("select id from rooms where updated_at < ?").all(before).map((r) => r.id as string)));
    },
    listRecentRooms: async (since) => many<RoomRow>("select data from rooms where updated_at >= ? order by rowid", since),
    async deleteRoom(id) {
      tx(() => removeRooms([id]));
    },

    listPlayers: async (roomId) => many<PlayerRow>("select data from players where room_id = ? order by rowid", roomId),
    getPlayerByToken: async (roomId, token) => one<PlayerRow>("select data from players where room_id = ? and token = ?", roomId, token),
    async insertPlayer(row) {
      try {
        q("insert into players (id, room_id, token, person_id, data) values (?, ?, ?, ?, ?)").run(row.id, row.room_id, row.token, row.person_id, json(row));
        return true;
      } catch (e) {
        if (isUnique(e)) return false;
        throw e;
      }
    },
    async updatePlayer(id, patch) {
      tx(() => {
        const p = one<PlayerRow>("select data from players where id = ?", id);
        if (p) putPlayer(Object.assign(p, patch));
      });
    },
    async deletePlayer(id) {
      tx(() => {
        for (const table of ["votes", "ratings"]) q(`delete from ${table} where player_id = ?`).run(id);
        q("delete from players where id = ?").run(id);
      });
    },
    async touchPlayer(id, at) {
      tx(() => {
        const p = one<PlayerRow>("select data from players where id = ?", id);
        if (p) putPlayer(Object.assign(p, { seen_at: at }));
      });
    },
    resumePlayer: async (roomId, personId, staleBefore, patch) =>
      tx(() => {
        const p = one<PlayerRow>("select data from players where room_id = ? and person_id = ?", roomId, personId);
        if (!p || (p.seen_at ?? Date.parse(p.joined_at)) >= staleBefore) return false;
        putPlayer(Object.assign(p, patch));
        return true;
      }),

    listPicks: async (roomId) => many<PickRow>("select data from picks where room_id = ? order by rowid", roomId),
    async insertPick(row) {
      try {
        q("insert into picks (id, room_id, person_id, deezer_id, data) values (?, ?, ?, ?, ?)").run(row.id, row.room_id, row.person_id, row.deezer_id, json(row));
        return true;
      } catch (e) {
        if (isUnique(e)) return false;
        throw e;
      }
    },
    async deletePick(roomId, id, personId) {
      q("delete from picks where room_id = ? and id = ? and person_id = ?").run(roomId, id, personId);
    },

    listTracks: async (roomId) => many<TrackRow>("select data from tracks where room_id = ? order by rowid", roomId),
    async insertTrack(row) {
      try {
        q("insert into tracks (id, room_id, deezer_id, dedupe_key, data) values (?, ?, ?, ?, ?)").run(row.id, row.room_id, row.deezer_id, row.dedupe_key, json(row));
        return true;
      } catch (e) {
        if (isUnique(e)) return false;
        throw e;
      }
    },
    async updateTrack(id, patch) {
      tx(() => {
        const t = one<TrackRow>("select data from tracks where id = ?", id);
        if (t) putTrack(Object.assign(t, patch));
      });
    },
    transitionTrack: async (id, from, patch) =>
      tx(() => {
        const t = one<TrackRow>("select data from tracks where id = ?", id);
        if (!t || t.status !== from) return false;
        putTrack(Object.assign(t, patch));
        return true;
      }),
    shrinkVoteEnd: async (id, expected, next) =>
      tx(() => {
        const t = one<TrackRow>("select data from tracks where id = ?", id);
        if (!t || t.vote_ends_at !== expected) return false;
        putTrack(Object.assign(t, { vote_ends_at: next }));
        return true;
      }),
    async deleteTracks(ids) {
      if (!ids.length) return;
      tx(() => {
        for (const table of ["votes", "ratings"]) q(`delete from ${table} where track_id in (${inList(ids.length)})`).run(...ids);
        q(`delete from tracks where id in (${inList(ids.length)})`).run(...ids);
      });
    },
    async resetGame(roomId) {
      tx(() => {
        for (const table of ["tracks", "votes", "ratings"]) q(`delete from ${table} where room_id = ?`).run(roomId);
      });
    },

    listVotes: async (roomId) => many<VoteRow>("select data from votes where room_id = ? order by rowid", roomId),
    async upsertVote(row) {
      tx(() => {
        const existing = one<VoteRow>("select data from votes where track_id = ? and player_id = ?", row.track_id, row.player_id);
        if (existing) {
          Object.assign(existing, { voted_person: row.voted_person, voted_at: row.voted_at });
          q("update votes set data = ? where id = ?").run(json(existing), existing.id);
        } else {
          q("insert into votes (id, room_id, track_id, player_id, data) values (?, ?, ?, ?, ?)").run(row.id, row.room_id, row.track_id, row.player_id, json(row));
        }
      });
    },
    async setVotePoints(points) {
      tx(() => {
        for (const { id, points: value } of points) {
          const v = one<VoteRow>("select data from votes where id = ?", id);
          if (v) q("update votes set data = ? where id = ?").run(json({ ...v, points: value }), id);
        }
      });
    },

    async cacheGet(keys) {
      const out = new Map<string, CacheRow>();
      for (let i = 0; i < keys.length; i += 500) {
        const chunk = keys.slice(i, i + 500);
        for (const r of many<CacheRow>(`select data from deezer_cache where key in (${inList(chunk.length)})`, ...chunk)) out.set(r.key, r);
      }
      return out;
    },
    async cachePut(rows) {
      tx(() => {
        for (const r of rows) q("insert into deezer_cache (key, data) values (?, ?) on conflict(key) do update set data = excluded.data").run(r.key, json(r));
      });
    },

    listAccounts: async () => many<AccountRow>("select data from accounts order by rowid"),
    getAccount: async (id) => one<AccountRow>("select data from accounts where id = ?", id),
    async insertAccount(row) {
      try {
        q("insert into accounts (id, data) values (?, ?)").run(row.id, json(row));
        return true;
      } catch (e) {
        if (isUnique(e)) return false;
        throw e;
      }
    },
    async updateAccount(id, patch) {
      tx(() => {
        const a = one<AccountRow>("select data from accounts where id = ?", id);
        if (a) q("update accounts set data = ? where id = ?").run(json(Object.assign(a, patch, { updated_at: now() })), id);
      });
    },
    async recordLoginAttempt(id, at, since, keep) {
      return tx(() => {
        const a = one<AccountRow>("select data from accounts where id = ?", id);
        if (!a) return null;
        a.failed_logins = [...(a.failed_logins ?? []).filter((t) => t >= since), at].slice(-keep);
        q("update accounts set data = ? where id = ?").run(json(a), id);
        return a.failed_logins;
      });
    },
    async deleteAccount(id) {
      tx(() => {
        q("delete from library_files where account_id = ?").run(id);
        q("delete from avatars where account_id = ?").run(id);
        q("delete from accounts where id = ?").run(id);
      });
    },

    listLibraryFiles: async (accountId) => many<LibraryFileRow>("select data from library_files where account_id = ? order by rowid", accountId),
    async saveLibraryFile(row) {
      // Comme le stockage par fichiers : un fichier remplacé passe en dernier.
      tx(() => {
        q("delete from library_files where id = ?").run(row.id);
        q("insert into library_files (id, account_id, data) values (?, ?, ?)").run(row.id, row.account_id, json(row));
      });
    },
    async deleteLibraryFile(accountId, id) {
      q("delete from library_files where account_id = ? and id = ?").run(accountId, id);
    },

    async getAvatar(accountId) {
      const r = q("select bytes from avatars where account_id = ?").get(accountId);
      return r ? new Uint8Array(r.bytes as Uint8Array) : null;
    },
    async putAvatar(accountId, data) {
      q("insert into avatars (account_id, bytes) values (?, ?) on conflict(account_id) do update set bytes = excluded.bytes").run(accountId, data);
    },
    async deleteAvatar(accountId) {
      q("delete from avatars where account_id = ?").run(accountId);
    },

    listRatings: async (roomId) => many<RatingRow>("select data from ratings where room_id = ? order by rowid", roomId),
    async setRating(row) {
      tx(() => {
        const existing = one<RatingRow>("select data from ratings where track_id = ? and player_id = ?", row.track_id, row.player_id);
        if (existing) q("update ratings set data = ? where id = ?").run(json({ ...existing, value: row.value }), existing.id);
        else q("insert into ratings (id, room_id, track_id, player_id, data) values (?, ?, ?, ?, ?)").run(row.id, row.room_id, row.track_id, row.player_id, json(row));
      });
    },
    async deleteRating(trackId, playerId) {
      q("delete from ratings where track_id = ? and player_id = ?").run(trackId, playerId);
    },

    getPersonStats: async (personIds) =>
      personIds.length ? many<PersonStats>(`select data from person_stats where person_id in (${inList(personIds.length)})`, ...personIds) : [],
    async savePersonStats(rows) {
      tx(() => {
        for (const r of rows) q("insert into person_stats (person_id, data) values (?, ?) on conflict(person_id) do update set data = excluded.data").run(r.person_id, json(r));
      });
    },

    async saveGame(row) {
      q("insert or replace into games (id, finished_at, persons, data) values (?, ?, ?, ?)").run(row.id, row.finished_at, json(row.persons), json(row));
    },
    // persons est un tableau JSON : « "lenny" » entre guillemets ne peut pas toucher « lenny2 ».
    listGames: async (personId, limit) =>
      many<GameRow>("select data from games where persons like ? order by finished_at desc limit ?", `%${json(personId)}%`, limit),
  };
  return store;
}

/** node:sqlite sans option : Node 22.13 ou plus récent (sur Node 22.12, il faut --experimental-sqlite). */
export function sqliteAvailable(): boolean {
  try {
    return Boolean(loadSqlite());
  } catch {
    return false;
  }
}

function loadSqlite(): SqliteModule {
  const getBuiltin = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
  const mod = getBuiltin?.call(process, "node:sqlite") as SqliteModule | undefined;
  if (!mod?.DatabaseSync) throw new Error(`node:sqlite demande Node 22.13 ou plus récent, ici ${process.version}`);
  return mod;
}

/** Premier lancement : reprend les données des fichiers JSON (sans les toucher). */
function importJsonFiles(db: Database, q: (sql: string) => Statement) {
  const read = <T>(file: string, fallback: T): T => {
    try {
      return JSON.parse(readFileSync(file, "utf8")) as T;
    } catch {
      return fallback;
    }
  };
  const localDb = dataDir("local-db");
  const accountsDir = dataDir("accounts");
  if (!existsSync(join(localDb, "db.json")) && !existsSync(join(accountsDir, "accounts.json"))) return;

  type Db = { rooms?: RoomRow[]; players?: PlayerRow[]; picks?: PickRow[]; tracks?: TrackRow[]; votes?: VoteRow[]; ratings?: RatingRow[] };
  const games = read<Db>(join(localDb, "db.json"), {});
  const cacheRows = read<Record<string, CacheRow>>(join(localDb, "deezer-cache.json"), {});
  const accounts = read<AccountRow[]>(join(accountsDir, "accounts.json"), []);
  const stats = read<Record<string, PersonStats>>(join(accountsDir, "stats.json"), {});

  db.exec("begin immediate");
  try {
    const ins = (sql: string, ...p: SqlValue[]) => {
      try {
        q(sql).run(...p);
      } catch (e) {
        if (!isUnique(e)) throw e;
      }
    };
    for (const r of games.rooms ?? []) ins("insert into rooms (id, code, status, updated_at, data) values (?, ?, ?, ?, ?)", r.id, r.code, r.status, r.updated_at, json(r));
    for (const p of games.players ?? []) ins("insert into players (id, room_id, token, person_id, data) values (?, ?, ?, ?, ?)", p.id, p.room_id, p.token, p.person_id, json(p));
    for (const p of games.picks ?? []) ins("insert into picks (id, room_id, person_id, deezer_id, data) values (?, ?, ?, ?, ?)", p.id, p.room_id, p.person_id, p.deezer_id, json(p));
    for (const t of games.tracks ?? []) ins("insert into tracks (id, room_id, deezer_id, dedupe_key, data) values (?, ?, ?, ?, ?)", t.id, t.room_id, t.deezer_id, t.dedupe_key, json(t));
    for (const v of games.votes ?? []) ins("insert into votes (id, room_id, track_id, player_id, data) values (?, ?, ?, ?, ?)", v.id, v.room_id, v.track_id, v.player_id, json(v));
    for (const r of games.ratings ?? []) ins("insert into ratings (id, room_id, track_id, player_id, data) values (?, ?, ?, ?, ?)", r.id, r.room_id, r.track_id, r.player_id, json(r));
    for (const r of Object.values(cacheRows)) ins("insert into deezer_cache (key, data) values (?, ?)", r.key, json(r));
    for (const a of accounts) ins("insert into accounts (id, data) values (?, ?)", a.id, json(a));
    for (const s of Object.values(stats)) ins("insert into person_stats (person_id, data) values (?, ?)", s.person_id, json(s));
    const libs = join(accountsDir, "libraries");
    for (const f of existsSync(libs) ? readdirSync(libs) : []) {
      for (const row of read<LibraryFileRow[]>(join(libs, f), [])) ins("insert into library_files (id, account_id, data) values (?, ?, ?)", row.id, row.account_id, json(row));
    }
    const avatars = join(accountsDir, "avatars");
    for (const f of existsSync(avatars) ? readdirSync(avatars) : []) {
      ins("insert into avatars (account_id, bytes) values (?, ?)", f, new Uint8Array(readFileSync(join(avatars, f))));
    }
    db.exec("commit");
    console.log(`Stockage : profils et parties repris des fichiers JSON dans SQLite (${accounts.length} profil${accounts.length > 1 ? "s" : ""}). Les fichiers restent en place.`);
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}

// Une seule connexion par processus (Next recharge les modules en développement).
const g = globalThis as unknown as { __qeSqlite?: Map<string, Store> };

/** La base locale du jeu : data/accounts/qui-ecoute.sqlite (ou dans QE_DATA_DIR). */
export function localSqliteStore(): Store {
  const file = dataDir("accounts", "qui-ecoute.sqlite");
  const stores = (g.__qeSqlite ??= new Map());
  let store = stores.get(file);
  if (!store) stores.set(file, (store = createSqliteStore(file)));
  return store;
}
