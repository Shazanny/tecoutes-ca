// Hasard reproductible : même graine, même résultat, sur tous les PC et à chaque appel.
// Sert au tirage des morceaux (chaque étape de préparation retrouve le même ordre) et au choix
// de l'extrait de paroles (tous les PC voient les mêmes lignes). Sans dépendance : testé dans random.test.ts.

/** Empreinte 32 bits d'un texte (FNV-1a). */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Générateur de nombres dans [0, 1) à partir d'une graine (mulberry32). */
export function seededRandom(seed: string): () => number {
  let a = hashSeed(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Les indices 0…n-1 dans un ordre aléatoire mais reproductible (mélange de Fisher-Yates). */
export function seededOrder(n: number, seed: string): number[] {
  const rand = seededRandom(seed);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** Un élément d'une liste non vide, toujours le même pour une même graine. */
export function seededPick<T>(list: readonly T[], seed: string): T {
  return list[hashSeed(seed) % list.length];
}
