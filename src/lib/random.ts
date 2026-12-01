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

/**
 * Ordre de tirage équilibré par artiste, reproductible. Un tirage uniforme par titre favorise les
 * artistes dont on a liké beaucoup de titres (142 titres du même artiste sur 1 500, c'est 1 chance
 * sur 11 à chaque morceau) sans que ce soit forcément ceux qu'on écoute le plus.
 * - Chaque titre pèse 1/√(nombre de titres de son artiste) : la chance d'un artiste grandit comme la
 *   racine de son nombre de titres, pas proportionnellement (tirage pondéré d'Efraimidis-Spirakis).
 * - Les répétitions d'un artiste passent après tous les autres artistes : pas deux fois le même
 *   artiste chez une personne tant qu'il en reste d'autres.
 * `groups[i]` : l'artiste du titre i (déjà normalisé).
 */
export function balancedOrder(groups: readonly string[], seed: string): number[] {
  const rand = seededRandom(seed);
  const count = new Map<string, number>();
  for (const g of groups) count.set(g, (count.get(g) ?? 0) + 1);
  // Clé u^(1/w), en logarithme pour rester précis : ln(u) · √n. La plus grande passe en premier.
  const keyed = groups.map((g, i) => ({ i, g, key: Math.log(rand() || Number.MIN_VALUE) * Math.sqrt(count.get(g)!) }));
  keyed.sort((a, b) => b.key - a.key || a.i - b.i);
  const seen = new Map<string, number>();
  const layered = keyed.map((k) => {
    const layer = seen.get(k.g) ?? 0;
    seen.set(k.g, layer + 1);
    return { i: k.i, layer };
  });
  // Tri stable : dans chaque couche, l'ordre pondéré est gardé.
  layered.sort((a, b) => a.layer - b.layer);
  return layered.map((k) => k.i);
}
