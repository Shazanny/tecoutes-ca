import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseMusicLink } from "./music-links";

describe("parseMusicLink", () => {
  test("Deezer : lien de morceau, avec ou sans langue", () => {
    assert.deepEqual(parseMusicLink("https://www.deezer.com/fr/track/3135556"), { kind: "deezer", id: 3135556 });
    assert.deepEqual(parseMusicLink("deezer.com/track/42?utm_source=x"), { kind: "deezer", id: 42 });
  });

  test("Deezer : lien court à suivre", () => {
    assert.equal(parseMusicLink("https://link.deezer.com/s/30ZgaMyX3x2G6JrX6Lzbp").kind, "deezer-short");
    assert.equal(parseMusicLink("https://deezer.page.link/abc").kind, "deezer-short");
  });

  test("Spotify", () => {
    assert.deepEqual(parseMusicLink("https://open.spotify.com/intl-fr/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"), {
      kind: "spotify",
      id: "4uLU6hMCjMI75M1A2tKUQC",
    });
  });

  test("YouTube, YouTube Music et liens courts", () => {
    const yt = { kind: "youtube", id: "dQw4w9WgXcQ" };
    assert.deepEqual(parseMusicLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x"), yt);
    assert.deepEqual(parseMusicLink("https://music.youtube.com/watch?v=dQw4w9WgXcQ"), yt);
    assert.deepEqual(parseMusicLink("https://youtu.be/dQw4w9WgXcQ?t=10"), yt);
    assert.deepEqual(parseMusicLink("https://youtube.com/shorts/dQw4w9WgXcQ"), yt);
  });

  test("Apple Music : morceau dans un album, ou page du morceau", () => {
    assert.deepEqual(parseMusicLink("https://music.apple.com/fr/album/humble/1440881047?i=1440881378"), { kind: "apple", id: "1440881378" });
    assert.deepEqual(parseMusicLink("https://music.apple.com/fr/song/humble/1440881378"), { kind: "apple", id: "1440881378" });
  });

  test("le reste est une recherche", () => {
    assert.deepEqual(parseMusicLink("  Orelsan   Basique "), { kind: "search", query: "Orelsan Basique" });
    assert.deepEqual(parseMusicLink("https://open.spotify.com/album/abc"), { kind: "search", query: "https://open.spotify.com/album/abc" });
    assert.deepEqual(parseMusicLink("AC/DC Thunderstruck"), { kind: "search", query: "AC/DC Thunderstruck" });
  });
});
