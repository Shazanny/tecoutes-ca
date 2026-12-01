import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { balancedOrder, hashSeed, seededOrder, seededPick, seededRandom } from "./random";

describe("hashSeed", () => {
  test("valeurs connues (FNV-1a 32 bits)", () => {
    assert.equal(hashSeed(""), 2166136261);
    assert.equal(hashSeed("a"), 0xe40c292c);
  });

  test("un caractère de différence change tout", () => {
    assert.notEqual(hashSeed("salon:lenny"), hashSeed("salon:lennz"));
  });
});

describe("seededRandom", () => {
  test("même graine, même suite", () => {
    const a = seededRandom("graine");
    const b = seededRandom("graine");
    assert.deepEqual(Array.from({ length: 5 }, a), Array.from({ length: 5 }, b));
  });

  test("toujours dans [0, 1)", () => {
    const r = seededRandom("bornes");
    for (let i = 0; i < 2000; i++) {
      const v = r();
      assert.ok(v >= 0 && v < 1);
    }
  });
});

describe("seededOrder", () => {
  test("une permutation complète de 0…n-1", () => {
    const order = seededOrder(50, "tirage");
    assert.deepEqual([...order].sort((x, y) => x - y), Array.from({ length: 50 }, (_, i) => i));
  });

  test("reproductible, et différent avec une autre graine", () => {
    assert.deepEqual(seededOrder(20, "a:hamza"), seededOrder(20, "a:hamza"));
    assert.notDeepEqual(seededOrder(20, "a:hamza"), seededOrder(20, "b:hamza"));
  });

  test("à peu près uniforme : chaque indice arrive en tête aussi souvent", () => {
    const first = new Array(5).fill(0);
    for (let k = 0; k < 5000; k++) first[seededOrder(5, `essai-${k}`)[0]]++;
    for (const n of first) assert.ok(n > 850 && n < 1150, `répartition : ${first.join(", ")}`);
  });

  test("cas limites", () => {
    assert.deepEqual(seededOrder(0, "x"), []);
    assert.deepEqual(seededOrder(1, "x"), [0]);
  });
});

test("seededPick", () => {
  const list = ["a", "b", "c"];
  assert.equal(seededPick(list, "graine"), seededPick(list, "graine"));
  assert.ok(list.includes(seededPick(list, "autre")));
});

describe("balancedOrder", () => {
  // Un artiste avec 100 titres, 20 artistes avec 2 titres chacun.
  const groups = [...Array(100).fill("gros"), ...Array.from({ length: 40 }, (_, i) => `petit${i >> 1}`)];

  test("une permutation complète, reproductible", () => {
    const a = balancedOrder(groups, "partie:lenny");
    assert.deepEqual([...a].sort((x, y) => x - y), groups.map((_, i) => i));
    assert.deepEqual(a, balancedOrder(groups, "partie:lenny"));
    assert.notDeepEqual(a, balancedOrder(groups, "partie:hamza"));
  });

  test("pas deux fois le même artiste tant qu'il en reste d'autres", () => {
    const first = balancedOrder(groups, "x").slice(0, 21).map((i) => groups[i]);
    assert.equal(new Set(first).size, 21);
  });

  test("l'artiste aux nombreux titres ne rafle plus le premier tirage", () => {
    let gros = 0;
    for (let s = 0; s < 2000; s++) if (groups[balancedOrder(groups, `s${s}`)[0]] === "gros") gros++;
    // Uniforme par titre : 100/140 ≈ 71 %. Pondéré par la racine : 10/(10 + 20·√2·…) ≈ 26 %.
    assert.ok(gros / 2000 < 0.4, `${gros / 20} %`);
    assert.ok(gros / 2000 > 0.1, `${gros / 20} %`);
  });
});
