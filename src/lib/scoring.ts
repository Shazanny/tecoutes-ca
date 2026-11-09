// Calcul des points d'un morceau.
//
// - Bonne réponse : 50 points de base.
// - Bonus de difficulté : jusqu'à +50 selon la part des autres joueurs qui se sont trompés.
//   Trouvé par tout le monde → +0. Seul à trouver → +50.
// - Bonus de rapidité : jusqu'à +50, qui baisse régulièrement entre le début de l'extrait
//   et la fin du temps de vote (30 s quand il n'y a pas de limite). C'est le dernier choix
//   qui compte : changer d'avis remet le chrono à l'heure du nouveau choix.
// - Mauvaise réponse : 0, même rapide.
// Si le morceau est dans la bibliothèque de plusieurs personnes, voter pour
// n'importe laquelle d'entre elles est une bonne réponse.
// Le propriétaire peut voter pour lui-même : il doit se souvenir de ses propres titres.
//
// Fichier sans dépendance serveur : le navigateur l'utilise aussi pour afficher le bonus en direct.

export const BASE_POINTS = 50;
export const MAX_DIFFICULTY = 50;
export const MAX_SPEED = 50;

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
};

export function scoreTrack(
  votes: { id: string; voted_person: string; ms: number }[],
  owners: string[],
  windowMs: number,
): VoteScore[] {
  const ownerSet = new Set(owners);
  const n = votes.length;
  const correctCount = votes.filter((v) => ownerSet.has(v.voted_person)).length;
  const wrong = n - correctCount;
  const difficulty = n > 1 ? Math.round((MAX_DIFFICULTY * wrong) / (n - 1)) : 0;
  return votes.map((v) => {
    const correct = ownerSet.has(v.voted_person);
    if (!correct) return { id: v.id, correct, points: 0, difficulty: 0, speed: 0 };
    const speed = speedBonus(v.ms, windowMs);
    return { id: v.id, correct, points: BASE_POINTS + difficulty + speed, difficulty, speed };
  });
}
