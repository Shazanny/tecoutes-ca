// Classement entre deux manches : avant / après la manche, rangs et places gagnées ou perdues.
// Sans dépendance au navigateur, pour pouvoir le tester à part.

export type ScoreInput = { playerId: string; points: number; roundPoints: number; streak: number };

export type LeaderRow = {
  id: string;
  /** Points avant la manche. */
  prev: number;
  /** Points après la manche. */
  points: number;
  /** Points de la manche (négatifs avec le malus du propriétaire). */
  gained: number;
  streak: number;
  /** Rang avant / après, avec ex æquo : 1 + nombre de joueurs qui ont strictement plus de points. */
  rankBefore: number;
  rankAfter: number;
  /**
   * Places gagnées (positif) ou perdues (négatif) : joueurs dépassés moins joueurs qui nous ont
   * dépassé. Une égalité qui se départage ne compte pas : à la manche 1, tout le monde part à 0,
   * personne ne « perd » de place parce qu'un autre a marqué.
   */
  move: number;
};

const rankIn = (values: number[], v: number) => 1 + values.filter((x) => x > v).length;

/**
 * Lignes dans l'ordre d'avant la manche (`before`) et d'après (`after`). À égalité, on garde
 * l'ordre précédent : personne ne passe devant quelqu'un qui a autant de points.
 */
export function leaderboard(playerIds: string[], scores: ScoreInput[]): { before: LeaderRow[]; after: LeaderRow[] } {
  const base = playerIds.map((id) => {
    const s = scores.find((x) => x.playerId === id);
    const points = s?.points ?? 0;
    const gained = s?.roundPoints ?? 0;
    return { id, prev: points - gained, points, gained, streak: s?.streak ?? 0 };
  });
  const prevs = base.map((r) => r.prev);
  const nows = base.map((r) => r.points);
  const rows: LeaderRow[] = base.map((r) => {
    const passed = base.filter((o) => o.prev > r.prev && o.points < r.points).length;
    const passedBy = base.filter((o) => o.prev < r.prev && o.points > r.points).length;
    return { ...r, rankBefore: rankIn(prevs, r.prev), rankAfter: rankIn(nows, r.points), move: passed - passedBy };
  });
  const before = [...rows].sort((a, b) => b.prev - a.prev || rows.indexOf(a) - rows.indexOf(b));
  const after = [...rows].sort((a, b) => b.points - a.points || before.indexOf(a) - before.indexOf(b));
  return { before, after };
}
