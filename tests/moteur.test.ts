// Tests du moteur de partie (src/lib/game.ts), de bout en bout, sans réseau ni navigateur :
// stockage local par défaut dans un dossier temporaire, faux Deezer (QE_FAUX_DEEZER), horloge simulée.
// Le stockage n'est lu que par son interface (Store) : les tests marchent avec les fichiers JSON comme
// avec SQLite.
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
let store: import("../src/lib/store/types").Store;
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
  store = (await import("../src/lib/store")).getStore();
});

after(() => {
  mock.timers.reset();
  // Une base SQLite ouverte ne se supprime pas sous Windows : on la ferme d'abord (si le stockage en a une).
  (store as { close?: () => void }).close?.();
  rmSync(DIR, { recursive: true, force: true });
});

beforeEach(() => {
  // Chaque test repart de la même heure (les salons des tests précédents restent, sans gêner).
  mock.timers.reset();
  now = T0;
  mock.timers.enable({ apis: ["Date"], now });
});

/** Morceaux d'un salon, lus directement dans le stockage. */
async function roomTracks(code: string) {
  const room = await store.getRoom(code);
  assert.ok(room, `salon ${code} introuvable`);
  return store.listTracks(room.id);
}

/** Le morceau en cours, lu dans le stockage (le jeu n'envoie pas le propriétaire avant la révélation). */
async function currentTrack(code: string, trackId: string) {
  const track = (await roomTracks(code)).find((t) => t.id === trackId);
  assert.ok(track, `morceau ${trackId} introuvable`);
  return track;
}

async function newGame(
  settings: Record<string, unknown> = {},
  beforeStart?: (code: string, tokens: Record<keyof typeof PEOPLE, string>) => Promise<void>,
) {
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
  await beforeStart?.(host.code, tokens);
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
  test("mode difficile : seulement des morceaux avec paroles (les autres sont remplacés)", async () => {
    const { fakeHasLyrics } = await import("../src/lib/fake-deezer");
    // Chacun a 6 morceaux, dont 2 sans paroles : pour en avoir 4, le tirage doit écarter les 2 autres.
    const { code } = await newGame({ mode: "lyrics", tracksPerPerson: 4 });
    const drawn = (await roomTracks(code)).filter((t) => t.position !== null);
    assert.equal(drawn.length, 12);
    for (const t of drawn) assert.ok(fakeHasLyrics(t.deezer_id), `${t.title} n'a pas de paroles`);
  });

  test("mode difficile : un morceau choisi à la main sans paroles est écarté, et c'est dit", async () => {
    const { fakeCatalog, fakeHasLyrics } = await import("../src/lib/fake-deezer");
    const pick = fakeCatalog().find((t) => !fakeHasLyrics(t.id) && !ownerOf.has(t.id))!;
    const { code, tokens } = await newGame({ mode: "lyrics" }, async (c, t) => {
      await game.addPick(c, t.bob, pick.id);
    });
    assert.ok(!(await roomTracks(code)).some((t) => t.deezer_id === pick.id && t.position !== null));
    const s = await game.getState(code, tokens.ana);
    assert.ok(s.notes.some((n) => n.includes("Sans paroles") && n.includes(pick.title)), s.notes.join(" | "));
  });

  test("mode difficile : LRCLIB en panne, on garde les morceaux au lieu de tout écarter", async () => {
    (globalThis as { __qeLyrics?: Map<number, unknown> }).__qeLyrics?.clear();
    process.env.QE_FAUX_LRCLIB = "panne";
    try {
      const { code, tokens } = await newGame({ mode: "lyrics", tracksPerPerson: 4 });
      const s = await game.getState(code, tokens.ana);
      assert.equal(s.status, "playing");
      assert.equal((await roomTracks(code)).filter((t) => t.position !== null).length, 12);
      assert.ok(s.notes.some((n) => n.includes("LRCLIB")), s.notes.join(" | "));
    } finally {
      delete process.env.QE_FAUX_LRCLIB;
      (globalThis as { __qeLyrics?: Map<number, unknown> }).__qeLyrics?.clear();
    }
  });

  test("partie filtrée par style : seulement des morceaux de ce style, et c'est dit pour les autres", async () => {
    const { fakeCatalog } = await import("../src/lib/fake-deezer");
    // Un morceau pop choisi à la main par Bob : il n'est pas du style de la partie.
    const pop = fakeCatalog().find((t) => t.genre === "Pop" && !ownerOf.has(t.id))!;
    const { code, tokens } = await newGame({ styles: ["rock"], tracksPerPerson: 3 }, async (c, t) => {
      await game.addPick(c, t.bob, pop.id);
    });
    const s = await game.getState(code, tokens.ana);
    assert.equal(s.status, "playing");
    assert.deepEqual(s.settings.styles, ["rock"]);
    const drawn = (await roomTracks(code)).filter((t) => t.position !== null);
    assert.equal(drawn.length, 3);
    for (const t of drawn) assert.equal(ownerOf.get(t.deezer_id), "bob", `${t.title} n'est pas rock`);
    assert.ok(s.notes.some((n) => n.includes("ana") && n.includes("cy") && n.includes("Rock")), s.notes.join(" | "));
    assert.ok(s.notes.some((n) => n.includes("Pas du style") && n.includes(pop.title)), s.notes.join(" | "));
  });

  test("partie filtrée par style : aucun morceau du style, retour au salon avec une explication", async () => {
    const { code, tokens } = await newGame({ styles: ["metal"] });
    const s = await game.getState(code, tokens.ana);
    assert.equal(s.status, "lobby");
    assert.ok(s.notes.some((n) => n.includes("Metal")), s.notes.join(" | "));
  });

  test("styles inconnus ignorés dans les réglages", async () => {
    const { code, tokens } = await newGame({ styles: ["rap", "n'importe quoi", "rap"] });
    assert.deepEqual((await game.getState(code, tokens.ana)).settings.styles, ["rap"]);
  });

  test("tirage : même nombre de morceaux pour chacun, jamais deux fois la même personne de suite", async () => {
    const { code, tokens } = await newGame();
    const s = await game.getState(code, tokens.ana);
    assert.equal(s.status, "playing");
    assert.equal(s.round!.total, 6);
    const order = (await roomTracks(code)).filter((t) => t.position !== null).sort((a, b) => a.position! - b.position!);
    const drawn = order.map((t) => t.drawn_for);
    for (const p of Object.keys(PEOPLE)) assert.equal(drawn.filter((d) => d === p).length, 2);
    for (let i = 1; i < drawn.length; i++) assert.notEqual(drawn[i], drawn[i - 1]);
  });

  test("le propriétaire n'est jamais envoyé avant la révélation", async () => {
    const { code, tokens } = await newGame();
    const s = await toVoting(code, tokens.bob);
    const json = JSON.stringify(s);
    assert.ok(!json.includes('"owners"'));
    assert.ok(!json.includes("drawn_for"));
    // Ni le titre ni l'ID Deezer du morceau en cours ne partent vers le navigateur.
    assert.ok(!json.includes(String((await currentTrack(code, s.round!.trackId)).deezer_id)));
    assert.equal(s.round!.reveal, undefined);
  });

  test("mode pochette : floue et sans son pendant le vote, nette et avec le son à la révélation", async () => {
    const { code, tokens } = await newGame({ mode: "cover" });
    const s = await toVoting(code, tokens.ana);
    const track = await currentTrack(code, s.round!.trackId);
    // Pas de son pendant le vote.
    const before = await game.previewFor(code, tokens.ana);
    assert.equal(before.url, null);
    assert.equal(before.later, true);
    // Une vignette à l'étape 0 : une case de couleur, sans les initiales de l'artiste.
    const tiny = await game.blurredCoverFor(code, tokens.bob);
    assert.equal(tiny.stage, 0);
    assert.doesNotMatch(new TextDecoder().decode(tiny.data), /<text|initial/i);
    // La vraie pochette n'est pas dans l'état envoyé aux navigateurs avant la révélation.
    assert.ok(!JSON.stringify(await game.getState(code, tokens.bob)).includes(track.cover!));
    // Au tiers du chrono, la vignette passe à l'étape 1 (c'est le serveur qui décide).
    advance(11_000);
    for (const t of Object.values(tokens)) await game.getState(code, t); // tout le monde est toujours là
    assert.equal((await game.blurredCoverFor(code, tokens.bob)).stage, 1);
    // Tout le monde vote : la révélation donne la pochette et le son part.
    for (const t of Object.values(tokens)) await game.vote(code, t, { trackId: s.round!.trackId, personId: track.owners[0] });
    const after = await game.getState(code, tokens.ana);
    assert.equal(after.round!.status, "revealed");
    assert.equal(after.round!.reveal!.cover, track.cover);
    const sound = await game.previewFor(code, tokens.ana);
    assert.ok(sound.url);
    assert.equal(sound.later, false);
  });

  test("mode pochette : jamais deux morceaux du même album (la pochette serait un cadeau)", async () => {
    const { fakeCatalog } = await import("../src/lib/fake-deezer");
    // Deux morceaux choisis à la main sur le même album, hors des bibliothèques : un seul passe.
    const byAlbum = Map.groupBy(fakeCatalog().filter((t) => !ownerOf.has(t.id)), (t) => t.album);
    const [a, b] = [...byAlbum.values()].find((l) => l.length >= 2)!;
    const { code, tokens } = await newGame({ mode: "cover", tracksPerPerson: 6 }, async (c, t) => {
      await game.addPick(c, t.cy, a.id);
      await game.addPick(c, t.cy, b.id);
    });
    const drawn = (await roomTracks(code)).filter((t) => t.position !== null);
    const albums = drawn.map((t) => `${t.album}|${t.artist}`);
    assert.equal(new Set(albums).size, albums.length, albums.join(" ; "));
    // Chaque bibliothèque a 6 morceaux sur 5 albums : 5 morceaux tirés, pas 6. Cy a en plus son choix.
    const count = (p: string) => drawn.filter((t) => t.drawn_for === p).length;
    assert.deepEqual([count("ana"), count("bob"), count("cy")], [5, 5, 6]);
    assert.equal(drawn.filter((t) => t.deezer_id === a.id || t.deezer_id === b.id).length, 1);
    const s = await game.getState(code, tokens.ana);
    assert.equal(s.status, "playing");
    assert.ok(s.notes.some((n) => n.includes("Même pochette") && (n.includes(a.title) || n.includes(b.title))), s.notes.join(" | "));
  });

  test("on ne vote pas avant le début de l'extrait", async () => {
    const { code, tokens } = await newGame();
    const s = await game.getState(code, tokens.ana);
    await assert.rejects(game.vote(code, tokens.ana, { trackId: s.round!.trackId, personId: "bob" }), /Attends le début/);
  });

  test("une manche : bonnes réponses, mauvaise réponse, révélation dès que tout le monde a voté", async () => {
    const { code, tokens } = await newGame();
    const s = await toVoting(code, tokens.ana);
    const { owners } = await currentTrack(code, s.round!.trackId);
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
    const owner = (await currentTrack(code, s.round!.trackId)).owners[0];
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
      heard.add((await currentTrack(code, s.round!.trackId)).deezer_id);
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
    const fresh = (await roomTracks(code)).filter((t) => t.position !== null);
    assert.equal(fresh.length, 6);
    for (const t of fresh) assert.ok(!heard.has(t.deezer_id), "un morceau déjà joué est revenu");
    for (const t of fresh) assert.ok(ownerOf.has(t.deezer_id));

    // La première partie est dans l'historique de chaque joueur, avec ce qui a été révélé.
    for (const p of Object.keys(PEOPLE)) {
      const [last] = await game.myHistory(p);
      assert.ok(last, `pas d'historique pour ${p}`);
      assert.equal(last.code, code);
      assert.equal(last.tracks.length, 6);
      assert.equal(last.players.length, 3);
      // Tout le monde a voté « ana » : seuls ses morceaux ont été trouvés, par tous.
      for (const t of last.tracks) assert.deepEqual(t.foundBy.length ? [...t.foundBy].sort() : [], t.owners.includes("ana") ? ["ana", "bob", "cy"] : []);
      assert.ok(last.players[0].points >= last.players[2].points);
    }
  });

  test("un artiste exclu de mes parties n'est jamais tiré chez moi", async () => {
    const { fakeCatalog } = await import("../src/lib/fake-deezer");
    // Bob exclut l'artiste qui a le plus de titres dans sa bibliothèque.
    const bobs = fakeCatalog().filter((t) => ownerOf.get(t.id) === "bob");
    const counts = Map.groupBy(bobs, (t) => t.artist);
    const [artist] = [...counts].sort((a, b) => b[1].length - a[1].length)[0];
    const { getStore } = await import("../src/lib/store");
    const now = new Date().toISOString();
    await getStore().insertAccount({ id: "bob", name: "bob", password_hash: "x", session_hashes: [], avatar_type: null, avatar_version: null, library_count: null, created_at: now, updated_at: now });
    await getStore().updateAccount("bob", { excluded_artists: [artist.toUpperCase()] }); // la casse ne compte pas
    try {
      const { code } = await newGame({ tracksPerPerson: 6 });
      const drawn = (await roomTracks(code)).filter((t) => t.position !== null && t.drawn_for === "bob");
      assert.ok(drawn.length > 0);
      for (const t of drawn) assert.notEqual(t.artist, artist);
    } finally {
      await getStore().updateAccount("bob", { excluded_artists: [] });
    }
  });

  test("filtre de style : un artiste connu hors style n'est plus cherché sur Deezer", async () => {
    const deezer = await import("../src/lib/fake-deezer");
    // Une partie « rock » d'abord : les styles des bibliothèques entrent dans le cache.
    await newGame({ styles: ["rock"], tracksPerPerson: 6 });
    deezer.fakeCalls.length = 0;
    // Deuxième partie « rock » : Ana (pop) et Cy (électro) sont connus hors style, rien à redemander.
    const { code } = await newGame({ styles: ["rock"], tracksPerPerson: 6 });
    const drawn = (await roomTracks(code)).filter((t) => t.position !== null);
    for (const t of drawn) assert.equal(ownerOf.get(t.deezer_id), "bob");
    const albums = deezer.fakeCalls.filter((c) => c.startsWith("album/"));
    assert.deepEqual(albums, [], `styles redemandés : ${albums.join(", ")}`);
    // Seuls les morceaux de Bob (dans le style) sont revérifiés : pas de recherche chez Ana ni Cy.
    assert.ok(deezer.fakeCalls.length <= 12, deezer.fakeCalls.join(", "));
  });

  test("filtre de style : le style de l'artiste (MusicBrainz) l'emporte sur celui de l'album (Deezer)", async () => {
    const { fakeCatalog } = await import("../src/lib/fake-deezer");
    const { artistCore } = await import("../src/lib/text");
    const { encodeTags } = await import("../src/lib/styles");
    // Un artiste d'Ana : ses albums sont « Pop » chez Deezer, mais MusicBrainz le dit metal
    // (comme Marilyn Manson et son album classé « Pop »).
    const artist = fakeCatalog().find((t) => ownerOf.get(t.id) === "ana")!.artist;
    await store.cachePut([
      { key: `mb:${artistCore(artist)}`, deezer_id: null, title: "", artist, album: "", cover: null, genres: encodeTags([{ name: "industrial metal", count: 10 }]), checked_at: new Date().toISOString() },
    ]);
    try {
      const { code } = await newGame({ styles: ["metal"], tracksPerPerson: 6 });
      const drawn = (await roomTracks(code)).filter((t) => t.position !== null);
      assert.ok(drawn.length > 0);
      for (const t of drawn) assert.equal(t.artist, artist);
    } finally {
      await store.cachePut([{ key: `mb:${artistCore(artist)}`, deezer_id: null, title: "", artist, album: "", cover: null, genres: encodeTags([{ name: "pop", count: 3 }]), checked_at: new Date().toISOString() }]);
    }
  });

  test("analyse en avance dans le salon : l'hôte seulement, puis tout est connu", async () => {
    const host = await game.createRoom({ presentPersons: Object.keys(PEOPLE), personId: "ana", pseudo: "Ana", settings: { styles: ["metal"] } });
    const bob = await game.joinRoom(host.code, { personId: "bob" });
    await assert.rejects(game.warmStyles(host.code, bob.token));
    let r = await game.warmStyles(host.code, host.token);
    for (let i = 0; i < 30 && !r.done; i++) r = await game.warmStyles(host.code, host.token);
    assert.ok(r.done);
    assert.equal(r.covered, r.artists);
  });
});
