// Limite d'essais de mot de passe par profil : au plus 10 essais en 10 minutes. Au-delà, le profil
// refuse toute connexion jusqu'à ce que les plus anciens essais sortent de la fenêtre.
// Chaque essai est compté AVANT de vérifier le mot de passe, en une seule opération du stockage
// (recordLoginAttempt) : des essais envoyés en même temps ne peuvent pas passer à travers.
// Les heures sont gardées sur le profil (pas en mémoire du serveur) : ça marche aussi avec plusieurs
// serveurs, comme sur Vercel. La liste est vidée quand le mot de passe est bon.
// Sans dépendance serveur : testé dans login-throttle.test.ts.

export const MAX_ATTEMPTS = 10;
export const WINDOW_MS = 10 * 60_000;
/** On ne garde pas plus que ça d'heures d'essai sur un profil. */
export const KEEP = MAX_ATTEMPTS * 2;

/** Essais encore dans la fenêtre (une heure dans le futur, horloge déréglée, ne compte pas). */
export function recentAttempts(attempts: number[] | undefined | null, now: number): number[] {
  return (attempts ?? []).filter((t) => now - t < WINDOW_MS && t <= now);
}

/**
 * Temps d'attente (ms) pour l'essai qu'on vient de compter (il est déjà dans la liste), 0 s'il peut
 * être vérifié. Bloqué tant que plus de 10 essais tiennent dans la fenêtre.
 */
export function waitAfterAttempt(attempts: number[] | undefined | null, now: number): number {
  const recent = recentAttempts(attempts, now).sort((a, b) => a - b);
  if (recent.length <= MAX_ATTEMPTS) return 0;
  // Le plus ancien des essais en trop doit sortir de la fenêtre.
  return Math.max(1, recent[recent.length - 1 - MAX_ATTEMPTS] + WINDOW_MS - now);
}

/** « dans 3 minutes », « dans moins d'une minute ». */
export function waitText(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  return ms < 60_000 ? "dans moins d'une minute" : `dans ${min} minute${min > 1 ? "s" : ""}`;
}
