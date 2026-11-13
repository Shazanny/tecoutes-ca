import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { computeTitles, type TitleId, type TitleInput } from "./titles";

// Trois joueurs (h, l, s), chacun propriétaire de deux morceaux.
const players = [
  { id: "ph", personId: "hamza" },
  { id: "pl", personId: "lenny" },
  { id: "ps", personId: "shaleena" },
];
const tracks = [
  { id: "t1", owners: ["hamza"] },
  { id: "t2", owners: ["lenny"] },
  { id: "t3", owners: ["shaleena"] },
  { id: "t4", owners: ["hamza"] },
  { id: "t5", owners: ["lenny"] },
  { id: "t6", owners: ["shaleena"] },
];
const vote = (trackId: string, playerId: string, votedPerson: string, ms = 5000) => ({ trackId, playerId, votedPerson, ms });

function game(over: Partial<TitleInput> = {}): TitleInput {
  return {
    players,
    tracks,
    votes: [
      // Hamza trouve tout, vite.
      ...["t1", "t2", "t3", "t4", "t5", "t6"].map((t, i) => vote(t, "ph", tracks[i].owners[0], 1500)),
      // Lenny trouve ses morceaux, se trompe sur les autres.
      vote("t1", "pl", "shaleena"),
      vote("t2", "pl", "lenny"),
      vote("t3", "pl", "hamza"),
      vote("t4", "pl", "shaleena"),
      vote("t5", "pl", "lenny"),
      vote("t6", "pl", "hamza"),
      // Shaleena ne reconnaît pas son t3, trouve le reste.
      vote("t1", "ps", "hamza", 9000),
      vote("t2", "ps", "lenny", 9000),
      vote("t3", "ps", "lenny", 9000),
      vote("t4", "ps", "hamza", 9000),
      vote("t5", "ps", "lenny", 9000),
      vote("t6", "ps", "shaleena", 9000),
    ],
    ratings: [],
    ...over,
  };
}

const holders = (input: TitleInput) => {
  const map = new Map<TitleId, string[]>();
  for (const t of computeTitles(input)) map.set(t.id, t.playerIds);
  return map;
};

describe("titres de fin de partie", () => {
  test("Oreille absolue et L'éclair", () => {
    const h = holders(game());
    assert.deepEqual(h.get("oreille"), ["ph"]);
    assert.deepEqual(h.get("eclair"), ["ph"]);
  });

  test("Amnésique : un morceau à soi pas reconnu", () => {
    assert.deepEqual(holders(game()).get("amnesique"), ["ps"]);
  });

  test("À côté de la plaque : au moins 3 mauvaises réponses", () => {
    assert.deepEqual(holders(game()).get("aveugle"), ["pl"]);
  });

  test("Livre ouvert et Mystère ambulant, d'après ce que les autres ont trouvé", () => {
    const h = holders(game());
    // Morceaux de Lenny : trouvés par Hamza et Shaleena, 4 sur 4.
    assert.deepEqual(h.get("livre"), ["pl"]);
    // Morceaux de Hamza : Lenny se trompe 2 fois, Shaleena trouve 2 fois → 50 %, pas assez bas.
    assert.equal(h.get("mystere"), undefined);
  });

  test("Goûts de chiotte et Meilleurs goûts, sans compter ses propres pouces", () => {
    const h = holders(
      game({
        ratings: [
          { trackId: "t2", playerId: "ph", value: -1 },
          { trackId: "t5", playerId: "ps", value: -1 },
          { trackId: "t5", playerId: "pl", value: 1 }, // son propre morceau : ne compte pas
          { trackId: "t1", playerId: "pl", value: 1 },
          { trackId: "t4", playerId: "ps", value: 1 },
        ],
      }),
    );
    assert.deepEqual(h.get("chiotte"), ["pl"]);
    assert.deepEqual(h.get("gouts"), ["ph"]);
  });

  test("égalité : le titre est partagé, tant que ça reste une minorité", () => {
    const ratings = [
      { trackId: "t1", playerId: "pl", value: 1 as const },
      { trackId: "t2", playerId: "ps", value: 1 as const },
    ];
    // À 4 joueurs, 2 ex æquo : le titre est partagé.
    const four = holders(game({ players: [...players, { id: "pt", personId: "thomas" }], ratings }));
    assert.deepEqual(four.get("gouts"), ["ph", "pl"]);
    // À 3 joueurs, 2 ex æquo, c'est la majorité : personne n'a le titre.
    assert.equal(holders(game({ ratings })).get("gouts"), undefined);
  });

  test("titre que tout le monde aurait : pas décerné", () => {
    // Chacun vote pour quelqu'un d'autre sur son propre morceau : tous amnésiques.
    const votes = [vote("t1", "ph", "lenny"), vote("t2", "pl", "shaleena"), vote("t3", "ps", "hamza")];
    assert.equal(holders(game({ tracks: tracks.slice(0, 3), votes })).get("amnesique"), undefined);
  });

  test("Bon public et Critique impitoyable : au moins 3 pouces donnés", () => {
    const ratings = ["t2", "t3", "t5"].map((trackId) => ({ trackId, playerId: "ph", value: 1 as const }));
    const down = ["t1", "t3", "t4"].map((trackId) => ({ trackId, playerId: "pl", value: -1 as const }));
    const h = holders(game({ ratings: [...ratings, ...down] }));
    assert.deepEqual(h.get("fan"), ["ph"]);
    assert.deepEqual(h.get("hater"), ["pl"]);
  });

  test("partie vide : aucun titre", () => {
    assert.deepEqual(computeTitles({ players, tracks: [], votes: [], ratings: [] }), []);
  });
});
