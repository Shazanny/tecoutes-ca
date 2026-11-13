// Titres de fin de partie (« Oreille absolue », « Goûts de chiotte »…), calculés d'après les votes
// et les pouces. Les titres liés à l'écoute changent avec le mode de jeu : en mode paroles, l'Oreille
// absolue devient le Roi du karaoké ; en mode pochette, l'Œil de lynx.
// Sans dépendance serveur : le calcul est testé dans titles.test.ts.

import type { CalloutTone } from "./callouts";
import type { GameMode } from "./types";

export type TitleId =
  | "oreille" | "eclair" | "gouts" | "chiotte" | "livre" | "mystere" | "amnesique" | "fan" | "hater" | "aveugle"
  // Mode paroles
  | "parolier" | "lecture" | "yaourt" | "trou"
  // Mode pochette
  | "lynx" | "coupdoeil" | "myope" | "pochette";

export type GameTitle = {
  id: TitleId;
  emoji: string;
  name: string;
  /** La phrase qui explique, avec le chiffre. */
  line: string;
  /** Joueurs qui ont le titre (plusieurs en cas d'égalité). */
  playerIds: string[];
  tone: CalloutTone;
};

export type TitleInput = {
  players: { id: string; personId: string }[];
  /** Morceaux révélés de la partie. */
  tracks: { id: string; owners: string[] }[];
  /** Votes notés. `votedPerson` vide : pas de vote (ligne du malus du propriétaire). */
  votes: { trackId: string; playerId: string; votedPerson: string; ms: number }[];
  ratings: { trackId: string; playerId: string; value: 1 | -1 }[];
};

/** Nom, emoji et ton de chaque titre, dans l'ordre d'affichage. */
export const TITLES: Record<TitleId, { emoji: string; name: string; tone: CalloutTone }> = {
  oreille: { emoji: "🎧", name: "Oreille absolue", tone: "gold" },
  eclair: { emoji: "⚡", name: "L'éclair", tone: "cyan" },
  gouts: { emoji: "💎", name: "Meilleurs goûts", tone: "green" },
  chiotte: { emoji: "🚽", name: "Goûts de chiotte", tone: "orange" },
  livre: { emoji: "📖", name: "Livre ouvert", tone: "purple" },
  mystere: { emoji: "🕵️", name: "Mystère ambulant", tone: "purple" },
  amnesique: { emoji: "🫠", name: "Amnésique", tone: "red" },
  aveugle: { emoji: "🙈", name: "À côté de la plaque", tone: "red" },
  fan: { emoji: "🥰", name: "Bon public", tone: "pink" },
  hater: { emoji: "🧐", name: "Critique impitoyable", tone: "pink" },
  parolier: { emoji: "🎤", name: "Roi du karaoké", tone: "gold" },
  lecture: { emoji: "📜", name: "Lecture rapide", tone: "cyan" },
  yaourt: { emoji: "🥣", name: "Chanteur en yaourt", tone: "red" },
  trou: { emoji: "🕳️", name: "Trou de mémoire", tone: "red" },
  lynx: { emoji: "👁️", name: "Œil de lynx", tone: "gold" },
  coupdoeil: { emoji: "📸", name: "Coup d'œil", tone: "cyan" },
  myope: { emoji: "👓", name: "Myope", tone: "red" },
  pochette: { emoji: "🎁", name: "Pochette surprise", tone: "purple" },
};

/** Les titres liés à l'écoute, remplacés selon le mode (les goûts et les pouces restent les mêmes). */
const BY_MODE: Partial<Record<GameMode, Partial<Record<TitleId, TitleId>>>> = {
  lyrics: { oreille: "parolier", eclair: "lecture", aveugle: "yaourt", amnesique: "trou" },
  cover: { oreille: "lynx", eclair: "coupdoeil", aveugle: "myope", amnesique: "pochette" },
};

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${Math.abs(n) > 1 ? many : word}`;
const seconds = (ms: number) => `${(ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;

/** Joueurs qui ont la meilleure valeur (la plus grande, ou la plus petite avec `lowest`). */
function best(values: Map<string, number>, lowest = false): { ids: string[]; value: number } | null {
  if (values.size === 0) return null;
  const top = lowest ? Math.min(...values.values()) : Math.max(...values.values());
  return { ids: [...values].filter(([, v]) => v === top).map(([id]) => id), value: top };
}

export function computeTitles(input: TitleInput, mode: GameMode = "audio"): GameTitle[] {
  const { players, tracks, votes, ratings } = input;
  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const personOf = new Map(players.map((p) => [p.id, p.personId]));
  const isOwner = (playerId: string, trackId: string) => trackById.get(trackId)?.owners.includes(personOf.get(playerId) ?? "") ?? false;
  const real = votes.filter((v) => v.votedPerson !== "" && trackById.has(v.trackId));
  const isRight = (v: { trackId: string; votedPerson: string }) => trackById.get(v.trackId)!.owners.includes(v.votedPerson);

  const count = (pred: (playerId: string) => number) => new Map(players.map((p) => [p.id, pred(p.id)]));
  const out: GameTitle[] = [];
  // Un titre que plus de la moitié des joueurs partagent ne distingue personne : il n'est pas décerné.
  const crowd = Math.max(1, Math.floor(players.length / 2));
  const give = (base: TitleId, ids: string[], line: string) => {
    const id = BY_MODE[mode]?.[base] ?? base;
    if (ids.length <= crowd) out.push({ id, ...TITLES[id], line, playerIds: ids });
  };

  // Oreille absolue : le plus de bonnes réponses.
  const correct = count((id) => real.filter((v) => v.playerId === id && isRight(v)).length);
  const ear = best(correct);
  if (ear && ear.value > 0) give("oreille", ear.ids, plural(ear.value, "bonne réponse", "bonnes réponses"));

  // L'éclair : le temps moyen le plus court sur ses bonnes réponses (au moins 2, ou 1 en partie courte).
  const minRight = tracks.length >= 4 ? 2 : 1;
  const speed = new Map<string, number>();
  for (const p of players) {
    const ms = real.filter((v) => v.playerId === p.id && isRight(v)).map((v) => v.ms);
    if (ms.length >= minRight) speed.set(p.id, Math.round(ms.reduce((a, b) => a + b, 0) / ms.length));
  }
  const fast = best(speed, true);
  if (fast) give("eclair", fast.ids, `${seconds(fast.value)} en moyenne pour trouver`);

  // Pouces reçus par les morceaux de chacun, sans compter les siens.
  const received = new Map<string, number>();
  for (const p of players) {
    const owned = new Set(tracks.filter((t) => t.owners.includes(p.personId)).map((t) => t.id));
    if (owned.size === 0) continue;
    received.set(p.id, ratings.filter((r) => owned.has(r.trackId) && r.playerId !== p.id).reduce((n, r) => n + r.value, 0));
  }
  const loved = best(received);
  if (loved && loved.value > 0) give("gouts", loved.ids, `+${plural(loved.value, "pouce")} sur ses morceaux`);
  const hated = best(received, true);
  if (hated && hated.value < 0) give("chiotte", hated.ids, `${plural(hated.value, "pouce")} sur ses morceaux`);

  // Livre ouvert / Mystère ambulant : part des autres joueurs qui ont trouvé ses morceaux.
  const found = new Map<string, number>();
  for (const p of players) {
    const others = real.filter((v) => v.playerId !== p.id && trackById.get(v.trackId)!.owners.includes(p.personId));
    if (others.length >= 2) found.set(p.id, others.filter(isRight).length / others.length);
  }
  const open = best(found);
  if (open && open.value >= 0.6) give("livre", open.ids, `Ses morceaux trouvés à ${Math.round(open.value * 100)} %`);
  const secret = best(found, true);
  if (secret && secret.value <= 0.4) give("mystere", secret.ids, `Ses morceaux trouvés à ${Math.round(secret.value * 100)} % seulement`);

  // Amnésique : le plus de morceaux à soi pas reconnus (vote pour quelqu'un d'autre, ou pas de vote).
  const lost = count((id) => votes.filter((v) => v.playerId === id && isOwner(id, v.trackId) && v.votedPerson !== personOf.get(id)).length);
  const amnesic = best(lost);
  if (amnesic && amnesic.value > 0) {
    const what = mode === "lyrics" ? "les paroles de" : mode === "cover" ? "la pochette de" : "";
    give("amnesique", amnesic.ids, `N'a pas reconnu ${what ? `${what} ` : ""}${plural(amnesic.value, "de ses morceaux", "de ses morceaux")}`);
  }

  // À côté de la plaque : le plus de mauvaises réponses (au moins 3).
  const wrong = count((id) => real.filter((v) => v.playerId === id && !isRight(v)).length);
  const blind = best(wrong);
  if (blind && blind.value >= 3) give("aveugle", blind.ids, plural(blind.value, "mauvaise réponse", "mauvaises réponses"));

  // Bon public / Critique impitoyable : le plus de pouces donnés, en haut ou en bas (au moins 3).
  const likes = count((id) => ratings.filter((r) => r.playerId === id && r.value > 0).length);
  const fan = best(likes);
  if (fan && fan.value >= 3) give("fan", fan.ids, `${plural(fan.value, "pouce")} en l'air`);
  const dislikes = count((id) => ratings.filter((r) => r.playerId === id && r.value < 0).length);
  const hater = best(dislikes);
  if (hater && hater.value >= 3) give("hater", hater.ids, `${plural(hater.value, "pouce")} vers le bas`);

  return out;
}
