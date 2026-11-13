import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { cleanColor, cleanTagline, PROFILE_COLORS, TAGLINE_MAX } from "./profile-style";

describe("cleanColor", () => {
  test("accepte seulement les couleurs de la palette", () => {
    assert.equal(cleanColor(PROFILE_COLORS[0].hex), PROFILE_COLORS[0].hex);
    assert.equal(cleanColor(" #EF4444 "), "#ef4444");
    assert.equal(cleanColor("#123456"), null);
    assert.equal(cleanColor("red; background: url(x)"), null);
    assert.equal(cleanColor(null), null);
  });
});

describe("cleanTagline", () => {
  test("une seule ligne, sans espaces en trop", () => {
    assert.equal(cleanTagline("  Metal\n  ou   rien \t"), "Metal ou rien");
  });

  test("vide : pas de phrase", () => {
    assert.equal(cleanTagline("   "), null);
    assert.equal(cleanTagline(42), null);
  });

  test("coupée à 60 caractères, sans casser un emoji", () => {
    const long = "🎸".repeat(80);
    const cut = cleanTagline(long)!;
    assert.equal([...cut].length, TAGLINE_MAX);
    assert.ok(cut.endsWith("🎸"));
  });
});
