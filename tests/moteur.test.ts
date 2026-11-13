// Tests du moteur de partie (src/lib/game.ts), de bout en bout, sans réseau ni navigateur :
// stockage par fichiers dans un dossier temporaire, faux Deezer (QE_FAUX_DEEZER), horloge simulée.
//   npm run test:moteur
// Lancé avec --conditions=react-server : les modules serveur importent « server-only ».

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, mock, test } from "node:test";

const DIR = mkdtempSync(join(tmpdir(), "qe-moteur-"));
process.env.QE_DATA_DIR = DIR;
process.env.QE_FAUX_DEEZER = "1";
process.env.QE_SIMULATION = "1"; // jamais Supabase, même si .env.local le configure

type Game = typeof import("../src/lib/game");
let game: Game;
const T0 = Date.parse("2026-11-13T20:00:00Z");
let now = T0;
const advance = (ms: number) => {
  now += ms;
  mock.timers.setTime(now);
};

// Trois personnes, chacune avec 6 morceaux d'un style du catalogue fictif.
const PEOPLE = { ana: "Pop", bob: "Rock", cy: "Electro" } as const;
const ownerOf = new Map<number, string>();

before(async () => {
  const catalog = JSON.parse(readFileSync(join(process.cwd(), "data", "fixtures", "faux-catalogue.json"), "utf8")).tracks as { id: number; title: string; artist: string; genre: string }[];
  mkdirSync(join(DIR, "generated"), { recursive: true });
  writeFileSync(join(DIR, "persons.json"), JSON.stringify(Object.keys(PEOPLE).map((id) => ({ id, name: id, avatar: null }))));
  for (const [id, genre] of Object.entries(PEOPLE)) {
    const lib = catalog.filter((t) => t.genre === genre).slice(0, 6);
    for (const t of lib) ownerOf.set(t.id, id);
    writeFileSync(join(DIR, "generated", `${id}.json`), JSON.stringify(lib.map((t) => ({ title: t.title, artist: t.artist, deezerId: t.id }))));
  }
  game = await import("../src/lib/game");
});

after(() => {
  mock.timers.reset();
  rmSync(DIR, { recursive: true, force: true });
});

beforeEach(() => {
  // Chaque test repart de la même heure (les salons des tests précédents restent, sans gêner).
  mock.timers.reset();
  now = T0;
  mock.timers.enable({ apis: ["Date"], now });
});

/** Le morceau en cours, lu directement dans le stockage (le jeu ne l'envoie pas avant la révélation). */
function currentTrack(trackId: string): { deezer_id: number; owners: string[] } {
  const db = JSON.parse(readFileSync(join(DIR, "local-db", "db.json"), "utf8"));
  return db.tracks.find((t: { id: string }) => t.id === trackId);
}

async function newGame(settings: Record<string, unknown> = {}) {
  const host = await game.createRoom({
    presentPersons: Object.keys(PEOPLE),
    personId: "ana",
    pseudo: "Ana",
    settings: { tracksPerPerson: 2, voteSeconds: 30, autoAdvance: false, ...settings },
  });
  const bob = await game.joinRoom(host.code, { personId: "bob" });
  const cy = await game.joinRoom(host.code, { personId: "cy" });
  const tokens = { ana: host.token, bob: bob.token, cy: cy.token };
  for (const t of Object.values(tokens)) await game.setReady(host.code, t, true);
  await game.startGame(host.code, host.token);
  for (let i = 0; i < 20 && !(await game.prepareStep(host.code, host.token)).done; i++);
  return { code: host.code, tokens };
}

/** Avance jusqu'au début de l'extrait de la manche en cours. */
async function toVoting(code: string, token: string) {
  const s = await game.getState(code, token);
  advance(Math.max(0, (s.round!.startsAt ?? now) - now) + 100);
  return game.getState(code, token);
}

describe("moteur de partie", () => {
  test("tirage : même nombre de morceaux pour chacun, jamais deux fois la même personne de suite", async () => {
    const { code, tokens } = await newGame();
    const s = await game.getState(code, tokens.ana);
    assert.equal(s.status, "playing");
    assert.equal(s.round!.total, 6);
    const db = JSON.parse(readFileSync(join(DIR, "local-db", "db.json"), "utf8"));
    const order = db.tracks.filter((t: { room_id: string; position: number | null }) => t.position !== null).sort((a: { position: number }, b: { position: number }) => a.position - b.position);
    const drawn = order.map((t: { drawn_for: string }) => t.drawn_for);
    for (const p of Object.keys(PEOPLE)) assert.equal(drawn.filter((d: string) => d === p).length, 2);
    for (let i = 1; i < drawn.length; i++) assert.notEqual(drawn[i], drawn[i - 1]);
  });

  test("le propriétaire n'est jamais envoyé avant la révélation", async () => {
    const { code, tokens } = await newGame();
    const s = await toVoting(code, tokens.bob);
    const json = JSON.stringify(s);
    assert.ok(!json.includes('"owners"'));
    assert.ok(!json.includes("drawn_for"));
    // Ni le titre ni l'ID Deezer du morceau en cours ne partent vers le navigateur.
    assert.ok(!json.includes(String(currentTrack(s.round!.trackId).deezer_id)));
    assert.equal(s.round!.reveal, undefined);
  });

  test("on ne vote pas avant le début de l'extrait", async () => {
    const { code, tokens } = await newGame();
    const s = await game.getState(code, tokens.ana);
    await assert.rejects(game.vote(code, tokens.ana, { trackId: s.round!.trackId, personId: "bob" }), /Attends le début/);
  });

  test("une manche : bonnes réponses, mauvaise réponse, révélation dès que tout le monde a voté", async () => {
    const { code, tokens } = await newGame();
    const s = await toVoting(code, tokens.ana);
    const { owners } = currentTrack(s.round!.trackId);
    const owner = owners[0];
    const other = Object.keys(PEOPLE).find((p) => p !== owner)!;
    // Chaque joueur vote ; le propriétaire vote pour lui.
    for (const [p, t] of Object.entries(tokens)) {
      advance(1000);
      const choice = p === owner ? owner : p === other ? owner : other;
      await game.vote(code, t, { trackId: s.round!.trackId, personId: choice });
    }
    const after = await game.getState(code, tokens.ana);
    assert.equal(after.round!.status, "revealed");
    assert.deepEqual(after.round!.reveal!.owners, owners);
    const byPerson = (p: string) => after.scores.find((x) => x.playerId === after.players.find((pl) => pl.personId === p)!.id)!;
    assert.ok(byPerson(owner).points > 0);
    assert.ok(byPerson(other).points > 0);
    const third = Object.keys(PEOPLE).find((p) => p !== owner && p !== other)!;
    assert.equal(byPerson(third).points, 0);
  });

  test("malus du propriétaire qui ne vote pas pour lui", async () => {
    const { code, tokens } = await newGame();
    const s = await toVoting(code, tokens.ana);
    const owner = currentTrack(s.round!.trackId).owners[0];
    const wrong = Object.keys(PEOPLE).find((p) => p !== owner)!;
    for (const [, t] of Object.entries(tokens)) await game.vote(code, t, { trackId: s.round!.trackId, personId: wrong });
    const after = await game.getState(code, tokens.ana);
    const ownerPlayer = after.players.find((p) => p.personId === owner)!;
    assert.equal(after.scores.find((x) => x.playerId === ownerPlayer.id)!.points, -50);
  });

  test("chaque vote raccourcit le chrono, jamais sous 5 s", async () => {
    const { code, tokens } = await newGame();
    const s = await toVoting(code, tokens.ana);
    const end0 = s.round!.voteEndsAt!;
    await game.vote(code, tokens.ana, { trackId: s.round!.trackId, personId: "bob" });
    const s1 = await game.getState(code, tokens.ana);
    assert.equal(s1.round!.voteEndsAt, end0 - 10_000);
    advance(14_000);
    await game.vote(code, tokens.bob, { trackId: s.round!.trackId, personId: "ana" });
    const s2 = await game.getState(code, tokens.ana);
    assert.equal(s2.round!.voteEndsAt, now + 5_000);
  });

  test("un joueur absent ne bloque pas la manche", async () => {
    const { code, tokens } = await newGame();
    const s = await toVoting(code, tokens.ana);
    // Bob ne donne plus signe de vie : Ana et Cy, si (chaque getState note leur présence).
    for (let i = 0; i < 4; i++) {
      advance(4_000);
      await game.getState(code, tokens.ana);
      await game.getState(code, tokens.cy);
    }
    await game.vote(code, tokens.ana, { trackId: s.round!.trackId, personId: "cy" });
    await game.vote(code, tokens.cy, { trackId: s.round!.trackId, personId: "ana" });
    const after = await game.getState(code, tokens.ana);
    assert.equal(after.players.find((p) => p.personId === "bob")!.absent, true);
    assert.equal(after.round!.status, "revealed");
  });

  test("partie jusqu'au bout, puis « Rejouer » ne repasse pas les mêmes morceaux", async () => {
    const { code, tokens } = await newGame();
    const heard = new Set<number>();
    for (let round = 0; round < 6; round++) {
      const s = await toVoting(code, tokens.ana);
      // Les navigateurs de Bob et Cy demandent l'état aussi : sinon, au bout de 15 s, ils seraient absents.
      for (const t of Object.values(tokens)) await game.getState(code, t);
      heard.add(currentTrack(s.round!.trackId).deezer_id);
      for (const t of Object.values(tokens)) await game.vote(code, t, { trackId: s.round!.trackId, personId: "ana" });
      await game.nextTrack(code, tokens.ana); // révélation → classement (ou fin à la dernière manche)
      if (round < 5) await game.nextTrack(code, tokens.ana); // classement → manche suivante
    }
    const end = await game.getState(code, tokens.ana);
    assert.equal(end.status, "finished");
    assert.equal(end.recap!.reduce((n, r) => n + r.tracks.length, 0), 6);

    await game.restart(code, tokens.ana);
    assert.equal((await game.getState(code, tokens.ana)).status, "lobby");
    await game.startGame(code, tokens.ana);
    for (let i = 0; i < 20 && !(await game.prepareStep(code, tokens.ana)).done; i++);
    const db = JSON.parse(readFileSync(join(DIR, "local-db", "db.json"), "utf8"));
    const room = db.rooms.find((r: { code: string }) => r.code === code);
    const fresh = db.tracks.filter((t: { room_id: string; position: number | null }) => t.room_id === room.id && t.position !== null);
    assert.equal(fresh.length, 6);
    for (const t of fresh) assert.ok(!heard.has(t.deezer_id), "un morceau déjà joué est revenu");
    for (const t of fresh) assert.ok(ownerOf.has(t.deezer_id));
  });
});
