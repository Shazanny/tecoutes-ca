// Vérifie la lecture des faux CSV de data/fixtures (un par format d'export).
// npm run test:import

import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { importFile, mergeTracks, splitYoutubeTitle } from "../src/lib/import";
import { artistsMatch, titlesMatch, trackKey } from "../src/lib/text";

const dir = "data/fixtures/players";
const load = (path: string) => importFile(path, readFileSync(`${dir}/${path}`));
let failures = 0;

function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures++;
    console.log(`  ÉCHEC  ${name}\n        ${(e as Error).message}`);
  }
}

console.log("\nTests d'import\n");

check("Spotify : guillemets, virgules, entités HTML, albums/artistes ignorés", () => {
  const { tracks, report } = load("spotify/likes.csv");
  assert.equal(report.encoding, "UTF-8 (BOM)");
  assert.equal(tracks.length, 5);
  assert.equal(tracks[1].title, 'Pour un pote - Bande originale du film "Brice 3"');
  assert.equal(tracks[2].title, "Hier encore, toujours");
  assert.equal(tracks[3].title, "I'm Only a Fool for You");
  assert.equal(tracks[0].isrc, "USAT21704212");
  assert.equal(report.skipped["albums (pas des titres)"], 1);
  assert.equal(report.skipped["artistes (pas des titres)"], 1);
  assert.equal(report.skipped["titre manquant"], 1);
  assert.equal(mergeTracks([tracks]).duplicates, 1);
});

check("Deezer : point-virgule, ID Deezer, fichier importé ignoré", () => {
  const { tracks, report } = load("deezer/likes.csv");
  assert.equal(report.delimiter, ";");
  assert.equal(tracks.length, 3);
  assert.equal(tracks[0].deezerId, 69879250);
  assert.equal(tracks[1].title, "Alors on danse; Radio Edit");
  assert.equal(tracks[1].isrc, undefined);
});

check("Apple Music : UTF-16 avec BOM, tabulations, en-têtes en français", () => {
  const { tracks, report } = load("apple-music/Bibliotheque.txt");
  assert.equal(report.encoding, "UTF-16 LE (BOM)");
  assert.equal(report.delimiter, "\t");
  assert.deepEqual(tracks.map((t) => t.artist), ["Queen", "Wolfgang Amadeus Mozart", "Initial D"]);
  assert.equal(tracks[1].title, "Lacrimosa, K. 626");
  assert.equal(tracks[2].title, "Déjà vu");
});

check("YouTube : artiste extrait du titre de la vidéo", () => {
  const { tracks, report } = load("youtube/likes.csv");
  assert.deepEqual(tracks.map((t) => `${t.artist} / ${t.title}`), [
    "Caravan Palace / Lone Digger",
    "Woodkid / Iron",
    "Creepy Nuts / Bling-Bang-Bang-Born",
    "Baby Lasagna / Rim Tim Tagi Dim",
  ]);
  assert.equal(report.skipped["artiste manquant"], 1);
  assert.equal(splitYoutubeTitle("Sans tiret ici"), null);
});

check("Ligne entière entre guillemets (export Shaleena)", () => {
  const { tracks } = load("ligne-entre-guillemets/likes.csv");
  assert.deepEqual(tracks.map((t) => `${t.title} / ${t.artist}`), [
    "Fais-les danser / Mac Tyer",
    "Nique les clones, Pt. II / Nekfeu",
    "depart / RL",
  ]);
  assert.equal(tracks[1].deezerId, 101764797);
});

check("Correspondance souple titre / artiste", () => {
  assert.ok(titlesMatch("Can't Hold Us (feat. Ray Dalton)", "Can't Hold Us"));
  assert.ok(titlesMatch("Alors on danse - Radio Edit", "Alors on danse"));
  assert.ok(titlesMatch("Où est la mélodie ?", "ou est la melodie"));
  assert.ok(!titlesMatch("Numb", "Numb Little Bug"));
  assert.ok(artistsMatch("Macklemore & Ryan Lewis", "Macklemore"));
  assert.ok(artistsMatch("Bigflo & Oli", "Bigflo & Oli"));
  assert.ok(artistsMatch("The Weeknd", "Weeknd"));
  assert.ok(!artistsMatch("Sia", "Stromae"));
  assert.equal(trackKey("Snowman", "Sia"), trackKey("Snowman (Deluxe)", "SIA"));
});

if (failures) {
  console.log(`\n${failures} test(s) en échec\n`);
  process.exit(1);
}
console.log("\nTout est bon\n");
