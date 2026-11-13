import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { applyGame, emptyStats, statsView, type FinishedGame } from "./stats";
import type { GameTitle } from "./titles";

const NOW = "2026-11-13T20:00:00.000Z";

const game: FinishedGame = {
  players: [
    { id: "pl", personId: "lenny" },
    { id: "ph", personId: "hamza" },
  ],
  tracks: [
    { id: "t1", owners: ["lenny"], genre: "Metal" },
    { id: "t2", owners: ["hamza"], genre: "Rap/Hip Hop" },
    { id: "t3", owners: ["lenny"], genre: "Rock" },
    { id: "t4", owners: ["hamza"], genre: null },
  ],
  votes: [
    { trackId: "t1", playerId: "pl", votedPerson: "lenny", ms: 4000, points: 120 },
    { trackId: "t2", playerId: "pl", votedPerson: "lenny", ms: 3000, points: 0 },
    { trackId: "t3", playerId: "pl", votedPerson: "lenny", ms: 2500, points: 130 },
    { trackId: "t4", playerId: "pl", votedPerson: "hamza", ms: 9000, points: 90 },
    { trackId: "t1", playerId: "ph", votedPerson: "lenny", ms: 1200, points: 140 },
    { trackId: "t2", playerId: "ph", votedPerson: "", ms: 0, points: -50 },
    { trackId: "t3", playerId: "ph", votedPerson: "hamza", ms: 5000, points: 0 },
  ],
  ratings: [
    { trackId: "t1", playerId: "ph", value: -1 },
    { trackId: "t3", playerId: "ph", value: -1 },
    { trackId: "t3", playerId: "pl", value: 1 }, // son propre morceau : ne compte pas
    { trackId: "t2", playerId: "pl", value: 1 },
  ],
};

const titles: GameTitle[] = [{ id: "chiotte", emoji: "🚽", name: "Goûts de chiotte", line: "", playerIds: ["pl"], tone: "orange" }];

describe("applyGame", () => {
  const [lenny, hamza] = applyGame([], game, titles, NOW);

  test("parties, victoires, bonnes réponses, points", () => {
    assert.equal(lenny.games, 1);
    assert.equal(lenny.wins, 1);
    assert.equal(hamza.wins, 0);
    assert.equal(lenny.rounds, 4);
    assert.equal(lenny.correct, 3);
    assert.equal(lenny.points, 340);
    // La ligne « pas de vote » ne compte pas comme une manche jouée, mais son malus compte.
    assert.equal(hamza.rounds, 2);
    assert.equal(hamza.points, 90);
  });

  test("bonne réponse la plus rapide", () => {
    assert.equal(lenny.fastest_ms, 2500);
    assert.equal(hamza.fastest_ms, 1200);
  });

  test("styles de ses morceaux et styles entendus", () => {
    assert.deepEqual(lenny.genres, { Metal: 1, Rock: 1 });
    assert.deepEqual(hamza.genres, { "Rap/Hip Hop": 1 });
    assert.deepEqual(hamza.heard, { Metal: 1, "Rap/Hip Hop": 1, Rock: 1 });
  });

  test("pouces reçus, sans les siens", () => {
    assert.equal(lenny.likes, 0);
    assert.equal(lenny.dislikes, 2);
    assert.equal(hamza.likes, 1);
  });

  test("titres gagnés", () => {
    assert.deepEqual(lenny.titles, { chiotte: 1 });
    assert.deepEqual(hamza.titles, {});
  });

  test("cumul avec les parties précédentes, sans modifier l'ancienne valeur", () => {
    const before = { ...emptyStats("lenny", NOW), games: 3, wins: 1, best_game: 500, fastest_ms: 900, genres: { Metal: 4 }, titles: { chiotte: 2 } };
    const [after] = applyGame([before], game, titles, NOW);
    assert.equal(after.games, 4);
    assert.equal(after.wins, 2);
    assert.equal(after.best_game, 500);
    assert.equal(after.fastest_ms, 900);
    assert.deepEqual(after.genres, { Metal: 5, Rock: 1 });
    assert.deepEqual(after.titles, { chiotte: 3 });
    assert.equal(before.games, 3);
  });
});

describe("statsView", () => {
  test("aucune partie : rien à afficher", () => {
    assert.equal(statsView(null), null);
    assert.equal(statsView(emptyStats("x", NOW)), null);
  });

  test("styles en pourcentage, du plus fréquent au moins fréquent", () => {
    const [lenny] = applyGame([{ ...emptyStats("lenny", NOW), genres: { Metal: 2 } }], game, titles, NOW);
    const view = statsView(lenny)!;
    assert.deepEqual(view.genres, [
      { name: "Metal", count: 3, percent: 75 },
      { name: "Rock", count: 1, percent: 25 },
    ]);
    assert.equal(view.accuracy, 75);
    assert.deepEqual(view.titles.map((t) => [t.id, t.count]), [["chiotte", 1]]);
  });
});
