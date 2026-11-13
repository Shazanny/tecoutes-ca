import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MAX_ATTEMPTS, recentAttempts, waitAfterAttempt, waitText, WINDOW_MS } from "./login-throttle";

const NOW = 1_800_000_000_000;
/** n essais, le dernier à NOW (celui qu'on vient de compter). */
const attempts = (n: number, step = 1_000) => Array.from({ length: n }, (_, i) => NOW - (n - 1 - i) * step);

describe("limite d'essais", () => {
  test("jusqu'à 10 essais dans la fenêtre : on vérifie le mot de passe", () => {
    assert.equal(waitAfterAttempt(attempts(1), NOW), 0);
    assert.equal(waitAfterAttempt(attempts(MAX_ATTEMPTS), NOW), 0);
    assert.equal(waitAfterAttempt(undefined, NOW), 0);
  });

  test("le 11e essai est refusé jusqu'à ce que le plus ancien sorte de la fenêtre", () => {
    const list = attempts(MAX_ATTEMPTS + 1);
    assert.equal(waitAfterAttempt(list, NOW), list[0] + WINDOW_MS - NOW);
    // Une fois le plus ancien sorti, il reste 10 essais : le suivant passe.
    assert.equal(waitAfterAttempt(list, list[0] + WINDOW_MS), 0);
  });

  test("50 essais d'un coup : tous sauf les 10 premiers sont refusés", () => {
    const list = Array.from({ length: 50 }, () => NOW);
    for (let k = 1; k <= 50; k++) assert.equal(waitAfterAttempt(list.slice(0, k), NOW) > 0, k > MAX_ATTEMPTS);
  });

  test("les vieux essais ne comptent plus", () => {
    const old = attempts(MAX_ATTEMPTS + 5).map((t) => t - WINDOW_MS - 120_000);
    assert.equal(waitAfterAttempt([...old, NOW], NOW), 0);
    assert.deepEqual(recentAttempts(old, NOW), []);
  });

  test("une heure dans le futur (horloge déréglée) est ignorée", () => {
    assert.deepEqual(recentAttempts([NOW + 5_000], NOW), []);
  });

  test("texte d'attente", () => {
    assert.equal(waitText(30_000), "dans moins d'une minute");
    assert.equal(waitText(61_000), "dans 2 minutes");
    assert.equal(waitText(60_000), "dans 1 minute");
  });
});
