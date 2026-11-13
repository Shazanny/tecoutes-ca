import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { lockedFor, MAX_FAILURES, recentFailures, waitText, WINDOW_MS, withFailure } from "./login-throttle";

const NOW = 1_800_000_000_000;
const fails = (n: number, start = NOW - 60_000, step = 1_000) => Array.from({ length: n }, (_, i) => start + i * step);

describe("limite d'essais", () => {
  test("moins de 10 erreurs : on peut essayer", () => {
    assert.equal(lockedFor(fails(MAX_FAILURES - 1), NOW), 0);
    assert.equal(lockedFor(undefined, NOW), 0);
  });

  test("10 erreurs dans la fenêtre : bloqué jusqu'à ce que la plus ancienne sorte", () => {
    const list = fails(MAX_FAILURES);
    assert.equal(lockedFor(list, NOW), list[0] + WINDOW_MS - NOW);
    assert.equal(lockedFor(list, list[0] + WINDOW_MS), 0);
  });

  test("les vieilles erreurs ne comptent plus", () => {
    const old = fails(MAX_FAILURES, NOW - WINDOW_MS - 120_000);
    assert.equal(lockedFor(old, NOW), 0);
    assert.deepEqual(recentFailures(old, NOW), []);
  });

  test("une heure dans le futur (horloge déréglée) est ignorée", () => {
    assert.deepEqual(recentFailures([NOW + 5_000], NOW), []);
  });

  test("withFailure ajoute l'erreur et oublie les anciennes", () => {
    const list = withFailure([NOW - WINDOW_MS - 1, NOW - 10], NOW);
    assert.deepEqual(list, [NOW - 10, NOW]);
    assert.equal(withFailure(fails(40), NOW).length, MAX_FAILURES * 2);
  });

  test("texte d'attente", () => {
    assert.equal(waitText(30_000), "dans moins d'une minute");
    assert.equal(waitText(61_000), "dans 2 minutes");
    assert.equal(waitText(60_000), "dans 1 minute");
  });
});
