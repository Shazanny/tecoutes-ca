import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildExcerpt, hiddenPhrases, lyricLines, maskLine, pickExcerpt, redact } from "./lyrics-excerpt";

const text = (parts: { text: string; hidden?: boolean }[]) => parts.map((p) => (p.hidden ? `[${p.text}]` : p.text)).join("");

describe("lyricLines", () => {
  test("enlève les lignes vides et les repères", () => {
    assert.deepEqual(lyricLines("[Couplet 1]\nUne ligne\n\n  deux   espaces \n(x2)\n[Refrain]"), ["Une ligne", "deux espaces"]);
  });
});

describe("pickExcerpt", () => {
  const lines = Array.from({ length: 40 }, (_, i) => `ligne ${i}`);

  test("même graine, même extrait (tous les PC voient le même)", () => {
    assert.deepEqual(pickExcerpt(lines, "piste-1"), pickExcerpt(lines, "piste-1"));
  });

  test("lignes consécutives, hors de l'intro", () => {
    const ex = pickExcerpt(lines, "piste-2");
    assert.equal(ex.length, 4);
    const first = Number(ex[0].split(" ")[1]);
    assert.ok(first >= 6, "évite les premières lignes");
    assert.deepEqual(ex, lines.slice(first, first + 4));
  });

  test("raccourcit quand les lignes sont longues", () => {
    const long = Array.from({ length: 10 }, () => "x".repeat(120));
    assert.equal(pickExcerpt(long, "s").length, 2);
  });

  test("chanson très courte : tout le texte", () => {
    assert.deepEqual(pickExcerpt(["a", "b"], "s"), ["a", "b"]);
  });
});

describe("masquage", () => {
  test("cache le titre, même au milieu de la ponctuation", () => {
    const phrases = hiddenPhrases("Basique", "Orelsan");
    assert.equal(text(maskLine("Okay, simple, basique, basique", phrases)), "Okay, simple, [basique], [basique]");
  });

  test("titre en plusieurs mots : seulement l'expression entière", () => {
    const phrases = hiddenPhrases("Life Will Change", "Lyn");
    assert.equal(text(maskLine("Life will change, you will see", phrases)), "[Life will change], you will see");
  });

  test("cache l'artiste, accents et casse compris", () => {
    const phrases = hiddenPhrases("Peu importe", "Orelsan feat. Quelqu'un");
    assert.equal(text(maskLine("C'est ORELSAN qui parle", phrases)), "C'est [ORELSAN] qui parle");
  });

  test("ignore « feat. » et « Remastered » dans le titre", () => {
    assert.deepEqual(hiddenPhrases("Humble (feat. X) - Remastered", "Kendrick Lamar")[0], ["humble"]);
  });
});

describe("buildExcerpt et redact", () => {
  test("pas assez de texte : pas d'extrait", () => {
    assert.equal(buildExcerpt("Une seule ligne", "T", "A", "s"), null);
  });

  test("pendant le vote, les mots cachés ne sont pas envoyés", () => {
    const ex = buildExcerpt("Je dis basique\nToujours basique\nEt simple", "Basique", "Orelsan", "s")!;
    const sent = JSON.stringify(redact(ex));
    assert.ok(!/basique/i.test(sent));
    assert.ok(sent.includes('"size":7'));
  });
});
