// Calcul des points d'un morceau.
//
// - Bonne réponse : 50 points de base.
// - Bonus de difficulté : jusqu'à +50 selon la part des autres joueurs qui se sont trompés.
//   Trouvé par tout le monde → +0. Seul à trouver → +50.
// - Bonus de rapidité : jusqu'à +50, qui baisse régulièrement entre le début de l'extrait
//   et la fin du temps de vote (30 s quand il n'y a pas de limite). C'est le dernier choix
//   qui compte : changer d'avis remet le chrono à l'heure du nouveau choix.
// - Mauvaise réponse : 0, même rapide.
// - Malus du propriétaire : −50 si le morceau est dans ta bibliothèque et que tu ne votes pas
//   pour toi (ou que tu ne votes pas du tout). Avec plusieurs propriétaires, voter pour un autre
//   propriétaire reste une bonne réponse, mais le malus s'ajoute : tu n'as pas reconnu ton morceau.
// Si le morceau est dans la bibliothèque de plusieurs personnes, voter pour
// n'importe laquelle d'entre elles est une bonne réponse.
//
// Fichier sans dépendance serveur : le navigateur l'utilise aussi pour afficher le bonus en direct.

export const BASE_POINTS = 50;
export const MAX_DIFFICULTY = 50;
export const MAX_SPEED = 50;
export const OWNER_PENALTY = 50;

/** Personne votée vide : le joueur n'a pas voté (ligne ajoutée à la révélation pour le malus). */
export const NO_VOTE = "";

/** Bonus de rapidité pour une réponse donnée `ms` millisecondes après le début de l'extrait. */
export function speedBonus(ms: number, windowMs: number): number {
  if (windowMs <= 0) return 0;
  const elapsed = Math.min(Math.max(ms, 0), windowMs);
  return Math.round(MAX_SPEED * (1 - elapsed / windowMs));
}

export type VoteScore = {
  id: string;
  correct: boolean;
  points: number;
  difficulty: number;
  speed: number;
  /** Malus du propriétaire qui n'a pas voté pour lui (0 sinon). */
  penalty: number;
};

export function scoreTrack(
  votes: { id: string; voted_person: string; voter_person: string; ms: number }[],
  owners: string[],
  windowMs: number,
): VoteScore[] {
  const ownerSet = new Set(owners);
  // La difficulté ne compte que les vrais votes.
  const real = votes.filter((v) => v.voted_person !== NO_VOTE);
  const n = real.length;
  const wrong = n - real.filter((v) => ownerSet.has(v.voted_person)).length;
  const difficulty = n > 1 ? Math.round((MAX_DIFFICULTY * wrong) / (n - 1)) : 0;
  return votes.map((v) => {
    const correct = ownerSet.has(v.voted_person);
    const penalty = ownerSet.has(v.voter_person) && v.voted_person !== v.voter_person ? OWNER_PENALTY : 0;
    const speed = correct ? speedBonus(v.ms, windowMs) : 0;
    const diff = correct ? difficulty : 0;
    return { id: v.id, correct, difficulty: diff, speed, penalty, points: (correct ? BASE_POINTS + diff + speed : 0) - penalty };
  });
}
