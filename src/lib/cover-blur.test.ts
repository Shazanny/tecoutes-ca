import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { coverKeys, coverStage, hasCover, nextCoverStageAt, plainCoverSvg, tinyCoverUrl } from "./cover-blur";

const T0 = 1_800_000_000_000;
const DEEZER = "https://cdn-images.dzcdn.net/images/cover/5718f7c81c27e0b2417e2a4c45224f8a/500x500-000000-80-0-0.jpg";
const OTHER = "https://cdn-images.dzcdn.net/images/cover/0123456789abcdef0123456789abcdef/500x500-000000-80-0-0.jpg";

describe("pochette floue", () => {
  test("trois étapes : début du vote, tiers du chrono, deux tiers", () => {
    const end = T0 + 30_000;
    assert.equal(coverStage(T0 - 2_000, T0, end), 0); // pendant l'annonce
    assert.equal(coverStage(T0 + 9_999, T0, end), 0);
    assert.equal(coverStage(T0 + 10_000, T0, end), 1);
    assert.equal(coverStage(T0 + 20_000, T0, end), 2);
    assert.equal(coverStage(T0 + 60_000, T0, end), 2);
  });

  test("chrono raccourci par les votes : les étapes arrivent plus tôt", () => {
    assert.equal(coverStage(T0 + 7_000, T0, T0 + 20_000), 1);
  });

  test("sans limite de temps : une étape toutes les 10 s", () => {
    assert.equal(coverStage(T0 + 9_000, T0, null), 0);
    assert.equal(coverStage(T0 + 15_000, T0, null), 1);
    assert.equal(coverStage(T0 + 25_000, T0, null), 2);
    assert.equal(nextCoverStageAt(T0, null, 0), T0 + 10_000);
  });

  test("heure de l'étape suivante", () => {
    assert.equal(nextCoverStageAt(T0, T0 + 30_000, 0), T0 + 10_000);
    assert.equal(nextCoverStageAt(T0, T0 + 30_000, 1), T0 + 20_000);
    assert.equal(nextCoverStageAt(T0, T0 + 30_000, 2), null);
    assert.equal(nextCoverStageAt(null, null, 0), null);
  });

  test("vignette Deezer à la taille demandée", () => {
    assert.equal(tinyCoverUrl(DEEZER, 6), DEEZER.replace("500x500", "6x6"));
    assert.equal(tinyCoverUrl("https://exemple.fr/pochette.jpg", 6), null);
  });

  test("vraie pochette ou pas", () => {
    assert.ok(hasCover(DEEZER));
    assert.ok(!hasCover("https://cdn-images.dzcdn.net/images/cover//500x500-000000-80-0-0.jpg"));
    assert.ok(!hasCover(null));
    assert.ok(hasCover("data:image/svg+xml;utf8,%3Csvg%3E%3C%2Fsvg%3E"));
  });

  test("même pochette : même image Deezer, ou même album du même artiste", () => {
    const ram = coverKeys({ cover: DEEZER, album: "Random Access Memories", artist: "Daft Punk" });
    const shared = (a: string[], b: string[]) => a.some((k) => b.includes(k));
    // Même image sous un autre nom (réédition, single tiré de l'album…).
    assert.ok(shared(ram, coverKeys({ cover: DEEZER.replace("500x500", "1000x1000"), album: "RAM (Édition 10 ans)", artist: "Daft Punk" })));
    // Même album, autre adresse (édition deluxe, invité en plus).
    const deluxe = coverKeys({ cover: OTHER, album: "Random Access Memories (Deluxe)", artist: "Daft Punk feat. Pharrell Williams" });
    assert.ok(shared(ram, deluxe));
    // Autre album du même artiste, ou même nom d'album chez un autre artiste.
    assert.ok(!shared(ram, coverKeys({ cover: OTHER, album: "Discovery", artist: "Daft Punk" })));
    assert.ok(!shared(ram, coverKeys({ cover: OTHER, album: "Random Access Memories", artist: "Justice" })));
    // Sans nom d'album, pas de clé inventée : seulement l'image.
    assert.deepEqual(coverKeys({ cover: null, album: "", artist: "Daft Punk" }), []);
  });

  test("pochette du faux Deezer : la couleur, sans les initiales", () => {
    const fake = `data:image/svg+xml;utf8,${encodeURIComponent('<svg><rect fill="#ec4899"/><text fill="#fff">MI</text></svg>')}`;
    const plain = plainCoverSvg(fake);
    assert.match(plain, /fill="#ec4899"/);
    assert.doesNotMatch(plain, /MI|text/);
  });
});
