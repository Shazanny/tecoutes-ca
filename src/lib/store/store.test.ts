// Contrat du stockage : la même suite pour le stockage par fichiers et pour SQLite.
// Les deux doivent se comporter pareil (transitions conditionnelles, doublons, suppressions en cascade…).

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { sqliteAvailable, type SqliteStore } from "./sqlite-store";
import type { AccountRow, PlayerRow, RoomRow, Store, TrackRow, VoteRow } from "./types";

// Sur un Node trop ancien (avant 22.13), node:sqlite n'est pas là sans option : le jeu
// garde alors les fichiers JSON, et les tests SQLite sont sautés.
const SKIP_SQLITE = sqliteAvailable() ? false : `node:sqlite indisponible sur Node ${process.version}`;

const DIR = mkdtempSync(join(tmpdir(), "qe-store-"));
process.env.QE_DATA_DIR = DIR; // lu au chargement du stockage par fichiers

let fileStoreRef: Store;
let sqliteRef: SqliteStore | undefined;
before(async () => {
  fileStoreRef = (await import("./file-store")).fileStore;
  if (!SKIP_SQLITE) sqliteRef = (await import("./sqlite-store")).createSqliteStore(join(DIR, "contrat.sqlite"));
});
after(() => {
  sqliteRef?.close(); // sous Windows, un fichier ouvert ne se supprime pas
  rmSync(DIR, { recursive: true, force: true });
});

let n = 0;
const uid = (p: string) => `${p}-${++n}`;
const iso = (ms = 0) => new Date(Date.parse("2024-01-01T12:00:00Z") + ms).toISOString(); // dans le passé

function room(over: Partial<RoomRow> = {}): RoomRow {
  const id = uid("room");
  return { id, code: id.toUpperCase().slice(-8), host_player_id: null, status: "lobby", present_persons: ["a", "b"], settings: {} as RoomRow["settings"], prep: null, notes: [], played: [], current_index: 0, created_at: iso(), updated_at: iso(), ...over };
}
const player = (roomId: string, personId: string, over: Partial<PlayerRow> = {}): PlayerRow => ({ id: uid("p"), room_id: roomId, token: uid("tok"), pseudo: personId, person_id: personId, ready: false, joined_at: iso(), seen_at: 1000, ...over });
function track(roomId: string, over: Partial<TrackRow> = {}): TrackRow {
  return { id: uid("t"), room_id: roomId, drawn_for: "a", owners: ["a"], dedupe_key: uid("key"), deezer_id: ++n, title: "T", artist: "A", album: "", cover: null, position: null, status: "pending", starts_at: null, vote_ends_at: null, revealed_at: null, scoreboard_at: null, created_at: iso(), ...over };
}
const vote = (r: RoomRow, t: TrackRow, p: PlayerRow, voted: string): VoteRow => ({ id: uid("v"), room_id: r.id, track_id: t.id, player_id: p.id, voted_person: voted, points: null, voted_at: 5, created_at: iso() });
const account = (id: string): AccountRow => ({ id, name: id, password_hash: "x:y", session_hashes: [], avatar_type: null, avatar_version: null, library_count: null, created_at: iso(), updated_at: iso() });

for (const kind of ["fichiers", "sqlite"] as const) {
  describe(`stockage ${kind}`, { skip: kind === "sqlite" && SKIP_SQLITE }, () => {
    const s = () => (kind === "fichiers" ? fileStoreRef : sqliteRef!);

    test("salon : création, lecture par code, mise à jour (updated_at avance), transition conditionnelle", async () => {
      const r = room();
      await s().createRoom(r);
      assert.equal((await s().getRoom(r.code))?.id, r.id);
      await s().updateRoom(r.id, { notes: ["ok"] });
      const updated = (await s().getRoom(r.code))!;
      assert.deepEqual(updated.notes, ["ok"]);
      assert.ok(updated.updated_at > r.updated_at);
      assert.equal(await s().transitionRoom(r.id, "playing", { status: "finished" }), false);
      assert.equal(await s().transitionRoom(r.id, "lobby", { status: "preparing" }), true);
      assert.equal((await s().getRoom(r.code))!.status, "preparing");
      assert.equal(await s().getRoom("INCONNU"), null);
    });

    test("joueurs : une personne par salon, jeton, reprise de place seulement si absent", async () => {
      const r = room();
      await s().createRoom(r);
      const a = player(r.id, "a");
      assert.equal(await s().insertPlayer(a), true);
      assert.equal(await s().insertPlayer(player(r.id, "a")), false);
      assert.equal((await s().getPlayerByToken(r.id, a.token))?.id, a.id);
      await s().updatePlayer(a.id, { ready: true, pseudo: "Ana" });
      await s().touchPlayer(a.id, 5000);
      const [got] = await s().listPlayers(r.id);
      assert.equal(got.ready, true);
      assert.equal(got.seen_at, 5000);
      assert.equal(await s().resumePlayer(r.id, "a", 4000, { token: "neuf", pseudo: "X", seen_at: 9000 }), false);
      assert.equal(await s().resumePlayer(r.id, "a", 6000, { token: "neuf", pseudo: "X", seen_at: 9000 }), true);
      assert.equal((await s().getPlayerByToken(r.id, "neuf"))?.id, a.id);
      assert.equal(await s().getPlayerByToken(r.id, a.token), null);
    });

    test("morceaux : pas de doublon (même ID Deezer ou même clé), transitions, fin du vote raccourcie", async () => {
      const r = room();
      await s().createRoom(r);
      const t = track(r.id);
      assert.equal(await s().insertTrack(t), true);
      assert.equal(await s().insertTrack(track(r.id, { deezer_id: t.deezer_id })), false);
      assert.equal(await s().insertTrack(track(r.id, { dedupe_key: t.dedupe_key })), false);
      assert.equal(await s().insertTrack(track(room().id, { deezer_id: t.deezer_id })), true, "autre salon : permis");
      await s().updateTrack(t.id, { position: 0 });
      assert.equal(await s().transitionTrack(t.id, "voting", { status: "revealed" }), false);
      assert.equal(await s().transitionTrack(t.id, "pending", { status: "voting", vote_ends_at: 30_000 }), true);
      assert.equal(await s().shrinkVoteEnd(t.id, 29_000, 20_000), false);
      assert.equal(await s().shrinkVoteEnd(t.id, 30_000, 20_000), true);
      const [got] = await s().listTracks(r.id);
      assert.equal(got.position, 0);
      assert.equal(got.vote_ends_at, 20_000);
    });

    test("votes : un par joueur et par morceau (le changement garde l'id), points", async () => {
      const r = room();
      await s().createRoom(r);
      const p = player(r.id, "a");
      await s().insertPlayer(p);
      const t = track(r.id);
      await s().insertTrack(t);
      const v = vote(r, t, p, "b");
      await s().upsertVote(v);
      await s().upsertVote({ ...vote(r, t, p, "a"), voted_at: 9 });
      const votes = await s().listVotes(r.id);
      assert.equal(votes.length, 1);
      assert.equal(votes[0].id, v.id);
      assert.equal(votes[0].voted_person, "a");
      assert.equal(votes[0].voted_at, 9);
      await s().setVotePoints([{ id: v.id, points: 125 }]);
      assert.equal((await s().listVotes(r.id))[0].points, 125);
    });

    test("pouces : un par joueur et par morceau, retrait", async () => {
      const r = room();
      await s().createRoom(r);
      const base = { room_id: r.id, track_id: uid("t"), player_id: uid("p"), created_at: iso() };
      await s().setRating({ id: uid("r"), value: 1, ...base });
      await s().setRating({ id: uid("r"), value: -1, ...base });
      const list = await s().listRatings(r.id);
      assert.equal(list.length, 1);
      assert.equal(list[0].value, -1);
      await s().deleteRating(base.track_id, base.player_id);
      assert.deepEqual(await s().listRatings(r.id), []);
    });

    test("suppressions en cascade : morceaux (votes, pouces), partie, salon, joueur", async () => {
      const r = room();
      await s().createRoom(r);
      const p = player(r.id, "a");
      await s().insertPlayer(p);
      const [t1, t2] = [track(r.id), track(r.id)];
      await s().insertTrack(t1);
      await s().insertTrack(t2);
      await s().upsertVote(vote(r, t1, p, "a"));
      await s().upsertVote(vote(r, t2, p, "a"));
      await s().setRating({ id: uid("r"), room_id: r.id, track_id: t1.id, player_id: p.id, value: 1, created_at: iso() });
      await s().deleteTracks([t1.id]);
      assert.equal((await s().listVotes(r.id)).length, 1);
      assert.equal((await s().listRatings(r.id)).length, 0);
      await s().deletePlayer(p.id);
      assert.equal((await s().listVotes(r.id)).length, 0);
      await s().resetGame(r.id);
      assert.equal((await s().listTracks(r.id)).length, 0);
      await s().insertPick({ id: uid("k"), room_id: r.id, person_id: "a", deezer_id: 1, title: "", artist: "", album: "", cover: null, created_at: iso() });
      await s().deleteRoom(r.id, r.code);
      assert.equal(await s().getRoom(r.code), null);
      assert.deepEqual(await s().listPicks(r.id), []);
    });

    test("vieux salons et salons récents", async () => {
      const old = room({ updated_at: "2020-01-01T00:00:00.000Z" });
      const recent = room({ updated_at: "2030-01-01T00:00:00.000Z" });
      await s().createRoom(old);
      await s().createRoom(recent);
      assert.ok((await s().listRecentRooms("2029-01-01T00:00:00.000Z")).some((x) => x.id === recent.id));
      await s().deleteOldRooms("2021-01-01T00:00:00.000Z");
      assert.equal(await s().getRoom(old.code), null);
      assert.ok(await s().getRoom(recent.code));
    });

    test("choix à la main : pas de doublon, retrait seulement par sa personne", async () => {
      const r = room();
      await s().createRoom(r);
      const pick = { id: uid("k"), room_id: r.id, person_id: "a", deezer_id: 42, title: "", artist: "", album: "", cover: null, created_at: iso() };
      assert.equal(await s().insertPick(pick), true);
      assert.equal(await s().insertPick({ ...pick, id: uid("k") }), false);
      await s().deletePick(r.id, pick.id, "b");
      assert.equal((await s().listPicks(r.id)).length, 1);
      await s().deletePick(r.id, pick.id, "a");
      assert.equal((await s().listPicks(r.id)).length, 0);
    });

    test("cache Deezer", async () => {
      const key = uid("q");
      await s().cachePut([{ key, deezer_id: 7, title: "T", artist: "A", album: "", cover: null, checked_at: iso() }]);
      assert.equal((await s().cacheGet([key, "absente"])).get(key)?.deezer_id, 7);
      assert.equal((await s().cacheGet([key, "absente"])).size, 1);
    });

    test("essais de mot de passe : comptés en une seule opération, même envoyés en même temps", async () => {
      const id = uid("essais").replace(/[^a-z0-9-]/g, "");
      await s().insertAccount(account(id));
      assert.equal(await s().recordLoginAttempt("personne", 1, 0, 20), null);
      // 30 essais simultanés : aucun ne doit en écraser un autre.
      await Promise.all(Array.from({ length: 30 }, (_, i) => s().recordLoginAttempt(id, 1_000 + i, 0, 100)));
      assert.equal((await s().getAccount(id))?.failed_logins?.length, 30);
      // Les heures avant `since` sont oubliées, et on garde les `keep` dernières.
      assert.deepEqual(await s().recordLoginAttempt(id, 2_000, 1_025, 3), [1_028, 1_029, 2_000]);
    });

    test("profils : création unique, mise à jour, fichiers importés, photo, suppression complète", async () => {
      const id = uid("acc").replace(/[^a-z0-9-]/g, "");
      assert.equal(await s().insertAccount(account(id)), true);
      assert.equal(await s().insertAccount(account(id)), false);
      await s().updateAccount(id, { library_count: 3 });
      assert.equal((await s().getAccount(id))?.library_count, 3);
      const file = { id: uid("f"), account_id: id, filename: "likes.csv", tracks: [{ title: "T", artist: "A" }], report: { encoding: "UTF-8", rows: 1, kept: 1, skipped: {} }, uploaded_at: iso() };
      await s().saveLibraryFile(file);
      await s().saveLibraryFile({ ...file, filename: "remplacé.csv" });
      const files = await s().listLibraryFiles(id);
      assert.equal(files.length, 1);
      assert.equal(files[0].filename, "remplacé.csv");
      await s().putAvatar(id, new Uint8Array([1, 2, 3]));
      assert.deepEqual([...((await s().getAvatar(id)) ?? [])], [1, 2, 3]);
      await s().deleteAccount(id);
      assert.equal(await s().getAccount(id), null);
      assert.deepEqual(await s().listLibraryFiles(id), []);
      assert.equal(await s().getAvatar(id), null);
    });

    test("historique des parties : seulement les miennes, de la plus récente à la plus ancienne", async () => {
      const me = uid("histo");
      const other = uid("autre");
      const game = (id: string, ms: number, persons: string[]) => ({
        id,
        finished_at: iso(ms),
        persons,
        game: { id, code: "ABCD", finishedAt: iso(ms), mode: "audio" as const, styles: [], players: [], tracks: [] },
      });
      await s().saveGame(game(uid("g"), 1000, [me, other]));
      await s().saveGame(game(uid("g"), 3000, [me]));
      await s().saveGame(game(uid("g"), 2000, [other]));
      // Un identifiant qui en contient un autre ne doit pas remonter ses parties.
      await s().saveGame(game(uid("g"), 4000, [`${me}x`]));
      const mine = await s().listGames(me, 10);
      assert.deepEqual(mine.map((g) => g.finished_at), [iso(3000), iso(1000)]);
      assert.equal((await s().listGames(me, 1)).length, 1);
      assert.equal(mine[0].game.code, "ABCD");
    });

    test("statistiques par personne", async () => {
      const id = uid("pers");
      assert.deepEqual(await s().getPersonStats([id]), []);
      const stats = { person_id: id, games: 1, wins: 0, rounds: 3, correct: 2, points: 90, best_game: 90, fastest_ms: 1200, genres: { Rock: 2 }, heard: {}, likes: 1, dislikes: 0, titles: {}, updated_at: iso() };
      await s().savePersonStats([stats]);
      await s().savePersonStats([{ ...stats, games: 2 }]);
      const [got] = await s().getPersonStats([id, "personne"]);
      assert.equal(got.games, 2);
    });
  });
}

describe("migration vers SQLite", { skip: SKIP_SQLITE }, () => {
  test("au premier lancement, reprend les profils et les parties des fichiers JSON", async () => {
    const dir = mkdtempSync(join(tmpdir(), "qe-migration-"));
    const previous = process.env.QE_DATA_DIR;
    process.env.QE_DATA_DIR = dir;
    try {
      mkdirSync(join(dir, "local-db"), { recursive: true });
      mkdirSync(join(dir, "accounts", "avatars"), { recursive: true });
      const r = room();
      writeFileSync(join(dir, "local-db", "db.json"), JSON.stringify({ rooms: [r], players: [player(r.id, "a")], picks: [], tracks: [], votes: [] }));
      writeFileSync(join(dir, "accounts", "accounts.json"), JSON.stringify([account("lenny")]));
      writeFileSync(join(dir, "accounts", "avatars", "lenny"), new Uint8Array([9, 9]));
      const { createSqliteStore } = await import("./sqlite-store");
      const db = createSqliteStore(join(dir, "qui-ecoute.sqlite"));
      assert.equal((await db.getRoom(r.code))?.id, r.id);
      assert.equal((await db.listPlayers(r.id)).length, 1);
      assert.equal((await db.getAccount("lenny"))?.name, "lenny");
      assert.deepEqual([...((await db.getAvatar("lenny")) ?? [])], [9, 9]);
      db.close();
    } finally {
      process.env.QE_DATA_DIR = previous;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
