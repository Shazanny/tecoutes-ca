import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { artistsMatch, decodeEntities, fold, primaryArtist, stripTitleNoise, titlesMatch, trackKey } from "./text";

describe("fold", () => {
  test("minuscules, sans accents ni ponctuation", () => {
    assert.equal(fold("  Beyoncé – Déjà Vu !! "), "beyonce deja vu");
    assert.equal(fold("Rock & Roll"), "rock and roll");
  });

  test("garde les lettres non latines", () => {
    assert.equal(fold("東京 Привет"), "東京 привет");
  });

  test("garde les (han)dakuten japonais : ペルソナ et ヘルソナ restent différents", () => {
    assert.equal(fold("ペルソナ4"), "ペルソナ4");
    assert.notEqual(fold("ペルソナ4"), fold("ヘルソナ4"));
    assert.equal(fold("ガンダム"), "ガンダム");
  });

  test("garde les voyelles des écritures indiennes dans le mot", () => {
    assert.equal(fold("हिन्दी गाना"), "हिन्दी गाना");
  });

  test("enlève toujours les accents latins, grecs et cyrilliques", () => {
    assert.equal(fold("Ça, c'est Noël à Montréal"), "ca cest noel a montreal");
    assert.equal(fold("Ελλάδα"), "ελλαδα");
  });

  test("ramène les caractères pleine chasse à leur forme simple", () => {
    assert.equal(fold("ＡＢＣ　１２３"), "abc 123");
  });
});

describe("stripTitleNoise", () => {
  test("enlève les mentions de version", () => {
    assert.equal(stripTitleNoise("Bohemian Rhapsody - Remastered 2011"), "Bohemian Rhapsody");
    assert.equal(stripTitleNoise("Alors on danse (Radio Edit)"), "Alors on danse");
    assert.equal(stripTitleNoise("Basique feat. Quelqu'un"), "Basique");
  });

  test("garde un tiret qui fait partie du titre", () => {
    assert.equal(stripTitleNoise("Chapitre 1 - Le début"), "Chapitre 1 - Le début");
  });
});

describe("trackKey", () => {
  test("même clé pour deux versions du même morceau", () => {
    assert.equal(trackKey("Bohemian Rhapsody - Remastered 2011", "Queen"), trackKey("Bohemian Rhapsody", "Queen"));
    assert.equal(trackKey("La Quête", "Orelsan, Thomas Bangalter"), trackKey("La quête", "Orelsan"));
  });

  test("« The » devant l'artiste ne compte pas", () => {
    assert.equal(trackKey("Help!", "The Beatles"), trackKey("Help", "Beatles"));
  });
});

describe("correspondances souples", () => {
  test("titres", () => {
    assert.ok(titlesMatch("Heartbeat, Heartbreak", "Heartbeat Heartbreak"));
    assert.ok(titlesMatch("DNA. (feat. Rihanna)", "DNA."));
    assert.ok(!titlesMatch("Humble", "Alright"));
  });

  test("artistes", () => {
    assert.ok(artistsMatch("Tyler, The Creator", "Tyler, The Creator"));
    assert.ok(artistsMatch("Kendrick Lamar feat. SZA", "Kendrick Lamar"));
    assert.ok(!artistsMatch("Metallica", "Megadeth"));
  });

  test("premier artiste d'une liste", () => {
    assert.equal(primaryArtist("Orelsan feat. Thomas Bangalter"), "Orelsan");
    assert.equal(primaryArtist("La Fève, Kosei"), "La Fève");
    assert.equal(primaryArtist("Simon/Garfunkel"), "Simon");
  });

  test("« AC/DC » est un seul artiste, pas « AC » et « DC »", () => {
    assert.equal(primaryArtist("AC/DC"), "AC/DC");
    assert.equal(primaryArtist("AC/DC, Brian Johnson"), "AC/DC");
    assert.ok(artistsMatch("AC/DC", "ACDC"));
    assert.ok(!artistsMatch("AC/DC", "AC Slater"));
    assert.equal(trackKey("Thunderstruck", "AC/DC"), "thunderstruck|ac dc");
  });
});

test("decodeEntities", () => {
  assert.equal(decodeEntities("Tom &amp; Jerry &#39;n&#x27; co&nbsp;!"), "Tom & Jerry 'n' co !");
});
