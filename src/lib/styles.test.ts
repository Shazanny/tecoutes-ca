import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { cleanStyles, decodeTags, encodeTags, familiesFromTags, matchesStyles, stylesLabel, stylesOfGenre, topTag, trackStyles } from "./styles";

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

  test("c'est le dernier mot qui décide (« indie pop » est de la pop, « pop rap » du rap)", () => {
    assert.deepEqual(stylesOfGenre("Pop Rock"), ["rock"]);
    assert.deepEqual(stylesOfGenre("indie pop"), ["pop"]);
    assert.deepEqual(stylesOfGenre("pop rap"), ["rap"]);
    assert.deepEqual(stylesOfGenre("alternative metal"), ["metal"]);
    assert.deepEqual(stylesOfGenre("alternative hip hop"), ["rap"]);
    assert.deepEqual(stylesOfGenre("alternative r&b"), ["rnb"]);
    assert.deepEqual(stylesOfGenre("electropop"), ["pop"]);
    assert.deepEqual(stylesOfGenre("french house"), ["electro"]);
    assert.deepEqual(stylesOfGenre("hardcore hip hop"), ["rap"]);
    assert.deepEqual(stylesOfGenre("dancehall"), ["monde"]);
    assert.deepEqual(stylesOfGenre("Variété Internationale"), ["pop"]);
    // KPop Demon Hunters : « Musique asiatique » chez Deezer, « k-pop » sur MusicBrainz.
    assert.deepEqual(stylesOfGenre("Musique asiatique"), ["pop"]);
    assert.deepEqual(stylesOfGenre("k-pop"), ["pop"]);
    assert.deepEqual(stylesOfGenre("Musique africaine"), ["monde"]);
  });

  test("une barre oblique sépare deux styles", () => {
    assert.deepEqual(stylesOfGenre("Rock/Metal"), ["rock", "metal"]);
    assert.deepEqual(stylesOfGenre("Rap/Hip Hop"), ["rap"]);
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

// Styles MusicBrainz relevés le 1er décembre 2026.
const MANSON = [
  { name: "industrial rock", count: 11 },
  { name: "industrial metal", count: 10 },
  { name: "alternative metal", count: 10 },
  { name: "alternative rock", count: 5 },
  { name: "industrial", count: 4 },
  { name: "rock", count: 2 },
  { name: "metal", count: 2 },
  { name: "drum and bass", count: 0 },
  { name: "american", count: -1 },
];
const BILLIE = [
  { name: "electropop", count: 12 },
  { name: "alternative pop", count: 11 },
  { name: "pop", count: 9 },
  { name: "alternative r&b", count: 5 },
  { name: "art pop", count: 4 },
];
const TOP = [
  { name: "alternative rock", count: 16 },
  { name: "indie pop", count: 9 },
  { name: "alternative hip hop", count: 6 },
  { name: "electropop", count: 4 },
  { name: "indietronica", count: 3 },
  { name: "pop rap", count: 3 },
  { name: "hip hop", count: 2 },
];

describe("familiesFromTags (MusicBrainz)", () => {
  test("Marilyn Manson : metal et rock, jamais pop", () => {
    assert.deepEqual(familiesFromTags(MANSON), ["metal", "rock"]);
    assert.equal(topTag(MANSON), "industrial rock");
  });

  test("Billie Eilish : pop, plus rock", () => {
    assert.deepEqual(familiesFromTags(BILLIE), ["pop"]);
  });

  test("un artiste à cheval garde les familles qui ont plus de la moitié des voix", () => {
    assert.deepEqual(familiesFromTags(TOP), ["rock", "pop", "rap"]);
    // Orelsan : « french » est une nationalité, pas un style ; 3 votes électro isolés ne comptent pas.
    const ORELSAN = [
      { name: "french", count: 4 },
      { name: "hip hop", count: 4 },
      { name: "france", count: 2 },
      { name: "hardcore hip hop", count: 2 },
      { name: "trance", count: 1 },
      { name: "dubstep", count: 1 },
      { name: "dance", count: 1 },
      { name: "edm", count: 1 },
      { name: "electro", count: 1 },
    ];
    assert.deepEqual(familiesFromTags(ORELSAN), ["rap"]);
    assert.equal(topTag(ORELSAN), "hip hop");
    assert.deepEqual(familiesFromTags([{ name: "hip hop", count: 4 }, { name: "edm", count: 1 }]), ["rap"]);
  });

  test("peu de votes : un seul vote suffit (rap français)", () => {
    assert.deepEqual(familiesFromTags([{ name: "rap", count: 1 }, { name: "gangsta rap", count: 0 }]), ["rap"]);
    assert.deepEqual(familiesFromTags([{ name: "american", count: 3 }]), []);
    assert.deepEqual(familiesFromTags(null), []);
  });

  test("MusicBrainz d'abord, le style de l'album Deezer en secours", () => {
    assert.deepEqual([...trackStyles(MANSON, ["Pop"])], ["metal", "rock"]);
    assert.deepEqual([...trackStyles([], ["Rap/Hip Hop"])], ["rap"]);
    assert.deepEqual([...trackStyles(null, null)], []);
  });

  test("les styles passent par le cache sans perte", () => {
    assert.deepEqual(decodeTags(encodeTags(MANSON)), MANSON);
  });
});
