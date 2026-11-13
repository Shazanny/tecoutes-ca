// Vignettes du mode pochette (src/lib/cover-fetch.ts) : une seule requête chez Deezer par pochette
// et par taille, quel que soit le nombre de PC. Sans réseau : fetch est remplacé.
//   npm run test:moteur
// Lancé avec --conditions=react-server : cover-fetch importe « server-only ».

import assert from "node:assert/strict";
import { afterEach, describe, mock, test } from "node:test";
import { tinyCover } from "../src/lib/cover-fetch";

const COVER = "https://cdn-images.dzcdn.net/images/cover/5718f7c81c27e0b2417e2a4c45224f8a/500x500-000000-80-0-0.jpg";
const jpeg = () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });

describe("vignettes du mode pochette", () => {
  afterEach(() => mock.restoreAll());

  test("une requête par pochette et par taille, même avec 8 PC en même temps", async () => {
    const calls: string[] = [];
    mock.method(globalThis, "fetch", async (url: string) => {
      calls.push(String(url));
      return jpeg();
    });
    const eight = await Promise.all(Array.from({ length: 8 }, () => tinyCover(COVER, 6)));
    for (const c of eight) assert.deepEqual([...c.data], [1, 2, 3]);
    await tinyCover(COVER, 6);
    await tinyCover(COVER, 12);
    assert.deepEqual(calls, [COVER.replace("500x500", "6x6"), COVER.replace("500x500", "12x12")]);
  });

  test("Deezer injoignable : case grise, rien n'est gardé, on réessaie à la demande suivante", async () => {
    const other = COVER.replace("5718f7c8", "99999999");
    let down = true;
    let calls = 0;
    mock.method(globalThis, "fetch", async () => {
      calls++;
      if (down) throw new Error("réseau coupé");
      return jpeg();
    });
    assert.equal((await tinyCover(other, 24)).type, "image/svg+xml");
    down = false;
    assert.equal((await tinyCover(other, 24)).type, "image/jpeg");
    assert.equal(calls, 2);
  });
});
