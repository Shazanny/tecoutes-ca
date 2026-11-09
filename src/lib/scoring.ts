// Calcul des points d'un morceau.
//
// - Bonne réponse : 50 points de base.
// - Bonus de difficulté : jusqu'à +50 selon la part des autres joueurs qui se sont trompés.
//   Trouvé par tout le monde → 50 pts. Seul à trouver → 100 pts.
// - Mauvaise réponse : 0.
// Si le morceau est dans la bibliothèque de plusieurs personnes, voter pour
// n'importe laquelle d'entre elles est une bonne réponse.
// Le propriétaire peut voter pour lui-même : il doit se souvenir de ses propres titres.

export const BASE_POINTS = 50;
export const MAX_BONUS = 50;

export function scoreTrack(
  votes: { id: string; voted_person: string }[],
  owners: string[],
): { id: string; points: number; correct: boolean }[] {
  const ownerSet = new Set(owners);
  const n = votes.length;
  const correctCount = votes.filter((v) => ownerSet.has(v.voted_person)).length;
  const wrong = n - correctCount;
  const bonus = n > 1 ? Math.round((MAX_BONUS * wrong) / (n - 1)) : 0;
  return votes.map((v) => {
    const correct = ownerSet.has(v.voted_person);
    return { id: v.id, correct, points: correct ? BASE_POINTS + bonus : 0 };
  });
}
