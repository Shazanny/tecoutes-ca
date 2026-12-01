import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { cleanStyles, matchesStyles, stylesLabel, stylesOfGenre } from "./styles";

describe("stylesOfGenre", () => {
  test("range les styles Deezer dans les familles, en français comme en anglais", () => {
    assert.deepEqual(stylesOfGenre("Rap/Hip Hop"), ["rap"]);
    assert.deepEqual(stylesOfGenre("R&B"), ["rnb"]);
    assert.deepEqual(stylesOfGenre("Metal"), ["metal"]);
    assert.deepEqual(stylesOfGenre("Variété française"), ["chanson"]);
    assert.deepEqual(stylesOfGenre("Electro"), ["electro"]);
    assert.deepEqual(stylesOfGenre("Electronic"), ["electro"]);
    assert.deepEqual(stylesOfGenre("Musique africaine"), ["monde"]);
    assert.deepEqual(stylesOfGenre("Films/Jeux vidéo"), ["bo"]);
    assert.deepEqual(stylesOfGenre("Classical"), ["bo"]);
    assert.deepEqual(stylesOfGenre("Alternative"), ["rock"]);
  });

  test("un style à cheval compte pour les deux familles", () => {
    assert.deepEqual(stylesOfGenre("Pop Rock"), ["pop", "rock"]);
  });

  test("pas de faux amis au milieu d'un mot", () => {
    assert.deepEqual(stylesOfGenre("Parapop"), []);
    assert.deepEqual(stylesOfGenre("Trap"), ["rap"]);
  });
});

describe("matchesStyles", () => {
  test("sans filtre, tout passe, même sans style connu", () => {
    assert.ok(matchesStyles(null, []));
    assert.ok(matchesStyles(["Jazz"], []));
  });

  test("avec un filtre, il faut une famille en commun", () => {
    assert.ok(matchesStyles(["Rap/Hip Hop"], ["rap"]));
    assert.ok(matchesStyles(["Pop", "Rock"], ["metal", "rock"]));
    assert.ok(!matchesStyles(["Pop"], ["rap"]));
    assert.ok(!matchesStyles(null, ["rap"]));
    assert.ok(!matchesStyles([], ["rap"]));
  });
});

describe("cleanStyles", () => {
  test("garde les familles connues, sans doublon, dans l'ordre de la liste", () => {
    assert.deepEqual(cleanStyles(["metal", "rap", "metal", "inconnu", 3]), ["rap", "metal"]);
    assert.deepEqual(cleanStyles("rap"), []);
    assert.deepEqual(cleanStyles(undefined), []);
  });

  test("libellé lisible pour les notes", () => {
    assert.equal(stylesLabel(["rap"]), "Rap / Hip-hop");
    assert.equal(stylesLabel(["rock", "metal"]), "Rock et Metal");
  });
});
