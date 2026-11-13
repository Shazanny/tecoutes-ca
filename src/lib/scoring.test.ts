import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { BASE_POINTS, MAX_SPEED, NO_VOTE, OWNER_PENALTY, scoreTrack, speedBonus } from "./scoring";

const WINDOW = 30_000;

/** Vote de `voter` (sa personne) pour `voted`, `ms` après le début de l'extrait. */
const v = (id: string, voter: string, voted: string, ms = 0) => ({ id, voter_person: voter, voted_person: voted, ms });
const byId = (scores: ReturnType<typeof scoreTrack>) => new Map(scores.map((s) => [s.id, s]));

describe("speedBonus", () => {
  test("bonus plein au début de l'extrait, nul à la fin de la fenêtre", () => {
    assert.equal(speedBonus(0, WINDOW), MAX_SPEED);
    assert.equal(speedBonus(WINDOW / 2, WINDOW), MAX_SPEED / 2);
    assert.equal(speedBonus(WINDOW, WINDOW), 0);
  });

  test("bornes : avant le début ou après la fin", () => {
    assert.equal(speedBonus(-500, WINDOW), MAX_SPEED);
    assert.equal(speedBonus(WINDOW * 3, WINDOW), 0);
  });

  test("fenêtre vide : pas de bonus", () => {
    assert.equal(speedBonus(0, 0), 0);
  });
});

describe("scoreTrack", () => {
  test("bonne réponse : base + difficulté + rapidité, mauvaise réponse : 0", () => {
    // a est propriétaire. a et b trouvent, c se trompe : 1 erreur sur 2 « autres » → difficulté 25.
    const s = byId(scoreTrack([v("1", "a", "a", 0), v("2", "b", "a", 15_000), v("3", "c", "b", 1_000)], ["a"], WINDOW));
    assert.deepEqual(s.get("1"), { id: "1", correct: true, difficulty: 25, speed: 50, penalty: 0, points: BASE_POINTS + 25 + 50 });
    assert.deepEqual(s.get("2"), { id: "2", correct: true, difficulty: 25, speed: 25, penalty: 0, points: BASE_POINTS + 25 + 25 });
    assert.deepEqual(s.get("3"), { id: "3", correct: false, difficulty: 0, speed: 0, penalty: 0, points: 0 });
  });

  test("seul à trouver : difficulté maximale", () => {
    const s = byId(scoreTrack([v("1", "b", "a", WINDOW), v("2", "c", "b"), v("3", "d", "c")], ["a"], WINDOW));
    assert.equal(s.get("1")?.difficulty, 50);
    assert.equal(s.get("1")?.points, BASE_POINTS + 50);
  });

  test("un seul votant : pas de bonus de difficulté", () => {
    const s = byId(scoreTrack([v("1", "b", "a", WINDOW)], ["a"], WINDOW));
    assert.equal(s.get("1")?.difficulty, 0);
    assert.equal(s.get("1")?.points, BASE_POINTS);
  });

  test("malus du propriétaire qui ne vote pas pour lui", () => {
    const s = byId(scoreTrack([v("1", "a", "b"), v("2", "b", "a")], ["a"], WINDOW));
    assert.equal(s.get("1")?.penalty, OWNER_PENALTY);
    assert.equal(s.get("1")?.points, -OWNER_PENALTY);
  });

  test("plusieurs propriétaires : voter pour l'autre est juste, mais le malus s'ajoute", () => {
    const s = byId(scoreTrack([v("1", "a", "b", 0), v("2", "c", "a", 0)], ["a", "b"], WINDOW));
    const a = s.get("1")!;
    assert.equal(a.correct, true);
    assert.equal(a.penalty, OWNER_PENALTY);
    assert.equal(a.points, BASE_POINTS + a.difficulty + a.speed - OWNER_PENALTY);
  });

  test("ligne « pas de vote » d'un propriétaire : malus, et ne compte pas dans la difficulté", () => {
    const s = byId(scoreTrack([v("1", "a", NO_VOTE), v("2", "b", "a", WINDOW), v("3", "c", "b")], ["a"], WINDOW));
    assert.equal(s.get("1")?.points, -OWNER_PENALTY);
    // 2 vrais votes, 1 erreur → difficulté 50 pour b.
    assert.equal(s.get("2")?.difficulty, 50);
  });
});
