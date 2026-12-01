// Stockage Supabase (Postgres). Utilisé quand NEXT_PUBLIC_SUPABASE_URL et
// SUPABASE_SERVICE_ROLE_KEY sont définis. La clé service_role reste côté serveur.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AccountRow, CacheRow, GameRow, LibraryFileRow, PersonStats, RatingRow, RoomPatch, Store } from "./types";

let client: SupabaseClient | null = null;

function db(): SupabaseClient {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

function check<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new Error(`Supabase : ${res.error.message}`);
  return res.data;
}

function many<T>(res: { data: T[] | null; error: { message: string } | null }): T[] {
  if (res.error) throw new Error(`Supabase : ${res.error.message}`);
  return res.data ?? [];
}

const isUniqueViolation = (e: { code?: string } | null) => e?.code === "23505";

/** Prévient les navigateurs abonnés en temps réel qu'un salon a changé. */
async function signal(roomId: string) {
  const room = check(await db().from("rooms").select("code").eq("id", roomId).maybeSingle());
  if (room) await db().from("room_signals").upsert({ code: room.code, version: Date.now() });
}

async function signalByCode(code: string) {
  await db().from("room_signals").upsert({ code, version: Date.now() });
}

const nowIso = () => new Date().toISOString();

export const supabaseStore: Store = {
  kind: "supabase",

  async createRoom(row) {
    check(await db().from("rooms").insert(row));
    await signalByCode(row.code);
  },
  async getRoom(code) {
    return check(await db().from("rooms").select("*").eq("code", code).maybeSingle());
  },
  async updateRoom(id, patch: RoomPatch) {
    check(await db().from("rooms").update({ ...patch, updated_at: nowIso() }).eq("id", id));
    await signal(id);
  },
  async transitionRoom(id, from, patch) {
    const rows = many(
      await db().from("rooms").update({ ...patch, updated_at: nowIso() }).eq("id", id).eq("status", from).select("id"),
    );
    if (rows.length) await signal(id);
    return rows.length > 0;
  },
  async deleteOldRooms(before) {
    // Les joueurs, morceaux et votes partent avec (ON DELETE CASCADE).
    check(await db().from("rooms").delete().lt("updated_at", before));
  },

  async listRecentRooms(since) {
    return many(await db().from("rooms").select("*").gte("updated_at", since));
  },
  async deleteRoom(id, code) {
    // Les joueurs, morceaux et votes partent avec (ON DELETE CASCADE).
    check(await db().from("rooms").delete().eq("id", id));
    // Les navigateurs encore ouverts redemandent l'état et voient que le salon n'existe plus.
    await signalByCode(code);
  },

  async listPlayers(roomId) {
    return many(await db().from("players").select("*").eq("room_id", roomId).order("joined_at"));
  },
  async getPlayerByToken(roomId, token) {
    return check(await db().from("players").select("*").eq("room_id", roomId).eq("token", token).maybeSingle());
  },
  async insertPlayer(row) {
    const res = await db().from("players").insert(row);
    if (isUniqueViolation(res.error)) return false;
    check(res);
    await signal(row.room_id);
    return true;
  },
  async updatePlayer(id, patch) {
    const rows = many(await db().from("players").update(patch).eq("id", id).select("room_id"));
    if (rows[0]) await signal(rows[0].room_id);
  },
  async deletePlayer(id) {
    const rows = many(await db().from("players").delete().eq("id", id).select("room_id"));
    if (rows[0]) await signal(rows[0].room_id);
  },
  async touchPlayer(id, at) {
    check(await db().from("players").update({ seen_at: at }).eq("id", id));
  },
  async resumePlayer(roomId, personId, staleBefore, patch) {
    // Mise à jour conditionnelle : si le joueur est revenu entre-temps, rien ne change.
    // seen_at vide : joueur d'une ancienne version, sans présence notée.
    const rows = many(
      await db()
        .from("players")
        .update(patch)
        .eq("room_id", roomId)
        .eq("person_id", personId)
        .or(`seen_at.lt.${Math.floor(staleBefore)},seen_at.is.null`)
        .select("id"),
    );
    if (!rows.length) return false;
    await signal(roomId);
    return true;
  },

  async listPicks(roomId) {
    return many(await db().from("picks").select("*").eq("room_id", roomId).order("created_at"));
  },
  async insertPick(row) {
    const res = await db().from("picks").insert(row);
    if (isUniqueViolation(res.error)) return false;
    check(res);
    await signal(row.room_id);
    return true;
  },
  async deletePick(roomId, id, personId) {
    check(await db().from("picks").delete().eq("room_id", roomId).eq("id", id).eq("person_id", personId));
    await signal(roomId);
  },

  async listTracks(roomId) {
    return many(await db().from("tracks").select("*").eq("room_id", roomId).order("created_at"));
  },
  async insertTrack(row) {
    const res = await db().from("tracks").insert(row);
    if (isUniqueViolation(res.error)) return false;
    check(res);
    return true;
  },
  async updateTrack(id, patch) {
    check(await db().from("tracks").update(patch).eq("id", id));
  },
  async transitionTrack(id, from, patch) {
    const rows = many(await db().from("tracks").update(patch).eq("id", id).eq("status", from).select("room_id"));
    if (rows[0]) await signal(rows[0].room_id);
    return rows.length > 0;
  },
  async shrinkVoteEnd(id, expected, next) {
    const rows = many(await db().from("tracks").update({ vote_ends_at: next }).eq("id", id).eq("vote_ends_at", expected).select("id"));
    return rows.length > 0;
  },
  async deleteTracks(ids) {
    if (ids.length) check(await db().from("tracks").delete().in("id", ids));
  },
  async resetGame(roomId) {
    check(await db().from("tracks").delete().eq("room_id", roomId));
  },

  async listVotes(roomId) {
    return many(await db().from("votes").select("*").eq("room_id", roomId).order("created_at"));
  },
  async upsertVote(row) {
    // Sans l'id : à l'insertion Postgres en génère un, à la mise à jour on garde l'ancien.
    const { id: _id, ...rest } = row;
    void _id;
    check(await db().from("votes").upsert(rest, { onConflict: "track_id,player_id" }).select("id"));
    await signal(row.room_id);
  },
  async setVotePoints(points) {
    await Promise.all(points.map((p) => db().from("votes").update({ points: p.points }).eq("id", p.id)));
  },

  async cacheGet(keys) {
    const out = new Map<string, CacheRow>();
    for (let i = 0; i < keys.length; i += 200) {
      const rows = many(await db().from("deezer_cache").select("*").in("key", keys.slice(i, i + 200)));
      for (const r of rows as CacheRow[]) out.set(r.key, r);
    }
    return out;
  },
  async cachePut(rows) {
    // Les lignes sans styles (tirage d'une partie) n'envoient pas la colonne : elles n'effacent pas
    // ceux déjà trouvés, et marchent même si la colonne genres n'a pas encore été ajoutée.
    const withGenres = rows.filter((r) => r.genres !== undefined);
    const without = rows
      .filter((r) => r.genres === undefined)
      .map((r) => {
        const copy = { ...r };
        delete copy.genres;
        return copy;
      });
    if (withGenres.length) check(await db().from("deezer_cache").upsert(withGenres));
    if (without.length) check(await db().from("deezer_cache").upsert(without));
  },

  async listAccounts() {
    return many(await db().from("accounts").select("*").order("created_at")) as AccountRow[];
  },
  async getAccount(id) {
    return check(await db().from("accounts").select("*").eq("id", id).maybeSingle()) as AccountRow | null;
  },
  async insertAccount(row) {
    const res = await db().from("accounts").insert(row);
    if (isUniqueViolation(res.error)) return false;
    check(res);
    return true;
  },
  async updateAccount(id, patch) {
    check(await db().from("accounts").update({ ...patch, updated_at: nowIso() }).eq("id", id));
  },
  async recordLoginAttempt(id, at, since, keep) {
    // Fonction record_login_attempt de supabase/schema.sql : un seul update, atomique.
    const list = check(await db().rpc("record_login_attempt", { p_id: id, p_at: at, p_since: since, p_keep: keep }));
    return Array.isArray(list) ? list.map(Number) : null;
  },
  async deleteAccount(id) {
    // Les fichiers importés et la photo partent avec (on delete cascade).
    check(await db().from("accounts").delete().eq("id", id));
  },

  async listLibraryFiles(accountId) {
    return many(await db().from("account_files").select("*").eq("account_id", accountId).order("uploaded_at")) as LibraryFileRow[];
  },
  async saveLibraryFile(row) {
    check(await db().from("account_files").upsert(row));
  },
  async deleteLibraryFile(accountId, id) {
    check(await db().from("account_files").delete().eq("account_id", accountId).eq("id", id));
  },

  async getAvatar(accountId) {
    const row = check(await db().from("account_avatars").select("data").eq("account_id", accountId).maybeSingle()) as { data: string } | null;
    return row ? new Uint8Array(Buffer.from(row.data, "base64")) : null;
  },
  async putAvatar(accountId, data) {
    check(await db().from("account_avatars").upsert({ account_id: accountId, data: Buffer.from(data).toString("base64") }));
  },
  async deleteAvatar(accountId) {
    check(await db().from("account_avatars").delete().eq("account_id", accountId));
  },

  async listRatings(roomId) {
    return many(await db().from("ratings").select("*").eq("room_id", roomId)) as RatingRow[];
  },
  async setRating(row) {
    // Sans l'id : à l'insertion Postgres en génère un, à la mise à jour on garde l'ancien.
    const { id: _id, ...rest } = row;
    void _id;
    check(await db().from("ratings").upsert(rest, { onConflict: "track_id,player_id" }).select("id"));
    await signal(row.room_id);
  },
  async deleteRating(trackId, playerId) {
    const rows = many(await db().from("ratings").delete().eq("track_id", trackId).eq("player_id", playerId).select("room_id"));
    if (rows[0]) await signal(rows[0].room_id);
  },

  async getPersonStats(personIds) {
    if (personIds.length === 0) return [];
    const rows = many(await db().from("person_stats").select("data").in("person_id", personIds)) as { data: PersonStats }[];
    return rows.map((r) => r.data);
  },
  async savePersonStats(rows) {
    if (rows.length === 0) return;
    check(await db().from("person_stats").upsert(rows.map((r) => ({ person_id: r.person_id, data: r, updated_at: r.updated_at }))));
  },

  async saveGame(row) {
    check(await db().from("games").upsert({ id: row.id, finished_at: row.finished_at, persons: row.persons, game: row.game }));
  },
  async listGames(personId, limit) {
    return many(await db().from("games").select("*").contains("persons", [personId]).order("finished_at", { ascending: false }).limit(limit)) as GameRow[];
  },
};
