// Statistiques cumulées d'une personne, mises à jour à la fin de chaque partie.
// Sans dépendance serveur : testé dans stats.test.ts.

import type { PersonStats } from "./store/types";
import { styleOf, stylesOfGenre } from "./styles";
import { TITLES, type GameTitle, type TitleId, type TitleInput } from "./titles";
import type { PersonStatsView } from "./types";

/** Une partie terminée, telle que la voient les statistiques. */
export type FinishedGame = Omit<TitleInput, "tracks" | "votes"> & {
  tracks: { id: string; owners: string[]; genre: string | null }[];
  votes: (TitleInput["votes"][number] & { points: number })[];
};

export function emptyStats(personId: string, now: string): PersonStats {
  return {
    person_id: personId,
    games: 0,
    wins: 0,
    rounds: 0,
    correct: 0,
    points: 0,
    best_game: null,
    fastest_ms: null,
    genres: {},
    heard: {},
    likes: 0,
    dislikes: 0,
    titles: {},
    updated_at: now,
  };
}

const bump = (rec: Record<string, number>, key: string, by = 1) => {
  rec[key] = (rec[key] ?? 0) + by;
};

/** Ajoute une partie aux statistiques de chaque joueur. `previous` : statistiques déjà connues. */
export function applyGame(previous: PersonStats[], game: FinishedGame, titles: GameTitle[], now: string): PersonStats[] {
  const byPerson = new Map(previous.map((s) => [s.person_id, structuredClone(s)]));
  const trackById = new Map(game.tracks.map((t) => [t.id, t]));
  const totals = new Map(game.players.map((p) => [p.id, game.votes.filter((v) => v.playerId === p.id).reduce((n, v) => n + v.points, 0)]));
  const top = Math.max(...totals.values());

  const out: PersonStats[] = [];
  for (const player of game.players) {
    const s = byPerson.get(player.personId) ?? emptyStats(player.personId, now);
    const mine = game.votes.filter((v) => v.playerId === player.id && trackById.has(v.trackId));
    const real = mine.filter((v) => v.votedPerson !== "");
    const right = real.filter((v) => trackById.get(v.trackId)!.owners.includes(v.votedPerson));
    const points = totals.get(player.id) ?? 0;

    s.games += 1;
    if (game.players.length > 1 && points === top) s.wins += 1;
    s.rounds += real.length;
    s.correct += right.length;
    s.points += points;
    s.best_game = s.best_game === null ? points : Math.max(s.best_game, points);
    const fastest = Math.min(...right.map((v) => v.ms));
    if (Number.isFinite(fastest)) s.fastest_ms = s.fastest_ms === null ? fastest : Math.min(s.fastest_ms, fastest);

    for (const t of game.tracks) {
      if (!t.genre) continue;
      bump(s.heard, t.genre);
      if (t.owners.includes(player.personId)) bump(s.genres, t.genre);
    }

    const owned = new Set(game.tracks.filter((t) => t.owners.includes(player.personId)).map((t) => t.id));
    for (const r of game.ratings) {
      if (!owned.has(r.trackId) || r.playerId === player.id) continue;
      if (r.value > 0) s.likes += 1;
      else s.dislikes += 1;
    }

    // Voulu : un titre de mode (Roi du karaoké, Œil de lynx…) est compté à part de celui qu'il
    // remplace (Oreille absolue) ; chacun a son nom et sa mise en scène, c'est une collection.
    for (const title of titles) if (title.playerIds.includes(player.id)) bump(s.titles, title.id);
    s.updated_at = now;
    out.push(s);
  }
  return out;
}

/**
 * Styles rangés par famille (« Rap/Hip Hop » de Deezer et « Rap / Hip-hop » de MusicBrainz ne font
 * qu'un, les anciennes parties avec les nouvelles) ; un style hors famille garde son nom.
 */
function byFamily(rec: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [name, n] of Object.entries(rec)) {
    const [family] = stylesOfGenre(name);
    const label = family ? styleOf(family).label : name;
    out[label] = (out[label] ?? 0) + n;
  }
  return out;
}

/** Styles triés du plus fréquent au moins fréquent, avec leur part (en %). */
function shares(raw: Record<string, number>, limit = 8): { name: string; count: number; percent: number }[] {
  const rec = byFamily(raw);
  const total = Object.values(rec).reduce((a, b) => a + b, 0);
  return Object.entries(rec)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count, percent: total ? Math.round((count / total) * 100) : 0 }));
}

/** Ce que la page du profil affiche. */
export function statsView(s: PersonStats | null): PersonStatsView | null {
  if (!s || s.games === 0) return null;
  return {
    games: s.games,
    wins: s.wins,
    rounds: s.rounds,
    correct: s.correct,
    accuracy: s.rounds ? Math.round((s.correct / s.rounds) * 100) : 0,
    points: s.points,
    average: Math.round(s.points / s.games),
    bestGame: s.best_game ?? 0,
    fastestMs: s.fastest_ms,
    genres: shares(s.genres),
    heard: shares(s.heard),
    likes: s.likes,
    dislikes: s.dislikes,
    titles: (Object.entries(s.titles) as [TitleId, number][])
      .filter(([id]) => id in TITLES)
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({ id, ...TITLES[id], count })),
  };
}
