// Limite d'essais de mot de passe par profil : après 10 erreurs en 10 minutes, le profil refuse
// toute connexion jusqu'à ce que la plus ancienne erreur sorte de la fenêtre.
// Les heures des erreurs sont gardées sur le profil (pas en mémoire du serveur) : ça marche aussi
// avec plusieurs serveurs, comme sur Vercel. Sans dépendance serveur : testé dans login-throttle.test.ts.

export const MAX_FAILURES = 10;
export const WINDOW_MS = 10 * 60_000;
/** On ne garde pas plus que ça d'heures d'erreur sur un profil. */
const KEEP = MAX_FAILURES * 2;

/** Erreurs encore dans la fenêtre. */
export function recentFailures(failures: number[] | undefined | null, now: number): number[] {
  return (failures ?? []).filter((t) => now - t < WINDOW_MS && t <= now);
}

/** Temps d'attente avant le prochain essai (ms), 0 si on peut essayer. */
export function lockedFor(failures: number[] | undefined | null, now: number): number {
  const recent = recentFailures(failures, now).sort((a, b) => a - b);
  if (recent.length < MAX_FAILURES) return 0;
  // Bloqué tant que les 10 dernières erreurs tiennent dans la fenêtre.
  const oldestCounted = recent[recent.length - MAX_FAILURES];
  return Math.max(0, oldestCounted + WINDOW_MS - now);
}

/** Liste après une nouvelle erreur. */
export function withFailure(failures: number[] | undefined | null, now: number): number[] {
  return [...recentFailures(failures, now), now].slice(-KEEP);
}

/** « dans 3 minutes », « dans moins d'une minute ». */
export function waitText(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  return ms < 60_000 ? "dans moins d'une minute" : `dans ${min} minute${min > 1 ? "s" : ""}`;
}
