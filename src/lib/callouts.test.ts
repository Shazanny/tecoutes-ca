import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { matchingCallouts, pickCallout, type CalloutId } from "./callouts";
import { NO_VOTE } from "./scoring";
import type { PublicPlayer, RevealView } from "./types";

// Joueurs p-a, p-b… qui jouent les personnes a, b…
const players = (...persons: string[]): PublicPlayer[] =>
  persons.map((id) => ({ id: `p-${id}`, pseudo: id.toUpperCase(), personId: id, isHost: id === persons[0], ready: true, absent: false }));

/**
 * Révélation : `votes` = { personne du votant: personne votée }, `ms` identique pour tous sauf précision.
 * Seuls les champs que lisent les annonces sont remplis : la conversion laisse RevealView grandir
 * (style, pouces…) sans casser ce test.
 */
function reveal(owners: string[], votes: Record<string, string>, ms: Record<string, number> = {}): RevealView {
  const view = {
    title: "Titre",
    artist: "Artiste",
    album: "",
    cover: null,
    owners,
    votes: Object.entries(votes).map(([voter, voted]) => ({
      playerId: `p-${voter}`,
      personId: voted,
      points: 0,
      difficulty: 0,
      speed: 0,
      penalty: 0,
      ms: ms[voter] ?? 8_000,
    })),
  };
  return view as RevealView;
}

const ids = (r: RevealView, ps: PublicPlayer[]) => matchingCallouts(r, ps, "p-a", (id) => id).map((c) => c.id).sort();
const pick = (r: RevealView, ps: PublicPlayer[]): CalloutId | undefined => pickCallout(r, ps, "p-a", (id) => id)?.id;

describe("annonces", () => {
  test("moins de deux votes : aucune annonce", () => {
    assert.deepEqual(ids(reveal(["a"], { a: "a" }), players("a", "b")), []);
  });

  test("PERFECT quand tout le monde a voté et trouvé", () => {
    const ps = players("a", "b", "c");
    const r = reveal(["a"], { a: "a", b: "a", c: "a" });
    assert.ok(ids(r, ps).includes("perfect"));
    // OBVIOUS s'applique aussi, mais PERFECT est plus rare.
    assert.equal(pick(r, ps), "perfect");
  });

  test("un absent qui n'a pas voté n'empêche pas PERFECT", () => {
    const ps = players("a", "b", "c");
    ps[2].absent = true;
    assert.equal(pick(reveal(["a"], { a: "a", b: "a" }), ps), "perfect");
  });

  test("WTF ?? : personne n'a trouvé et au moins 3 personnes dans le même piège", () => {
    const ps = players("a", "b", "c", "d");
    assert.equal(pick(reveal(["a"], { a: "b", b: "c", c: "b", d: "b" }), ps), "wtf");
  });

  test("CHAOS : chacun a voté pour quelqu'un de différent", () => {
    const ps = players("a", "b", "c");
    const r = reveal(["d"], { a: "b", b: "c", c: "a" });
    assert.ok(ids(r, ps).includes("chaos"));
    assert.ok(!ids(r, ps).includes("mystery"));
  });

  test("MASTERCLASS ou T'ÉCOUTES ÇA ? selon qui est le seul à trouver", () => {
    const ps = players("a", "b", "c");
    assert.equal(pick(reveal(["c"], { a: "c", b: "a", c: "b" }), ps), "masterclass");
    assert.ok(ids(reveal(["c"], { a: "b", b: "a", c: "c" }), ps).includes("tecoutes"));
  });

  test("LOOSER : un propriétaire vote pour quelqu'un d'autre", () => {
    const ps = players("a", "b");
    assert.ok(ids(reveal(["a"], { a: "b", b: "a" }), ps).includes("looser"));
  });

  test("FLASH : bonne réponse en moins de 2 secondes", () => {
    const ps = players("a", "b", "c");
    const r = reveal(["a"], { a: "a", b: "c", c: "b" }, { a: 900 });
    assert.ok(ids(r, ps).includes("flash"));
  });

  test("une ligne « pas de vote » ne compte pas comme un vote", () => {
    const ps = players("a", "b", "c");
    const r = reveal(["a"], { a: NO_VOTE, b: "a", c: "a" });
    assert.ok(!ids(r, ps).includes("perfect"));
  });
});
