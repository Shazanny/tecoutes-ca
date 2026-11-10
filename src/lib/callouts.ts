// Annonces style arcade à la révélation (« OBVIOUS », « MASTERCLASS »…), choisies d'après les votes.
// Plusieurs annonces peuvent s'appliquer à la même manche : on garde la plus rare (voir RARITY).

import { NO_VOTE } from "./scoring";
import type { PublicPlayer, RevealView } from "./types";

export type CalloutTone = "gold" | "green" | "red" | "purple" | "cyan" | "orange" | "pink";

export type CalloutId = "perfect" | "wtf" | "chaos" | "mystery" | "masterclass" | "tecoutes" | "looser" | "obvious" | "flash";

export type Callout = {
  id: CalloutId;
  /** Le mot affiché en grand. */
  word: string;
  /** La phrase en dessous, qui explique. */
  line: string;
  tone: CalloutTone;
};

/** Temps de réponse sous lequel une bonne réponse est un « FLASH ». */
export const FLASH_MS = 2000;

function listNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;
}

/**
 * Fréquence de chaque annonce, en % des manches où elle s'applique (mesurée sur 200 000 manches
 * simulées : 3 à 7 joueurs, chacun trouve plus ou moins selon la difficulté du morceau, le
 * propriétaire se reconnaît 85 % du temps). Quand plusieurs annonces s'appliquent, la plus rare gagne.
 */
export const RARITY: Record<CalloutId, number> = {
  wtf: 0.4,
  mystery: 2.6,
  masterclass: 4.4,
  chaos: 8.7,
  perfect: 9.9,
  tecoutes: 11.6,
  looser: 15,
  flash: 22.6,
  obvious: 32.2,
};

/** Toutes les annonces qui s'appliquent à cette manche, sans ordre. */
export function matchingCallouts(
  reveal: RevealView,
  players: PublicPlayer[],
  meId: string | null,
  personName: (personId: string) => string,
): Callout[] {
  const nameOf = (playerId: string) =>
    playerId === meId ? "toi" : (players.find((p) => p.id === playerId)?.pseudo ?? "quelqu'un");
  const personOfPlayer = (playerId: string) => players.find((p) => p.id === playerId)?.personId;

  const voters = reveal.votes.filter((v) => v.personId !== NO_VOTE);
  const n = voters.length;
  if (n < 2) return [];
  const right = voters.filter((v) => reveal.owners.includes(v.personId));

  // Votes par personne choisie, du plus voté au moins voté.
  const tally = new Map<string, number>();
  for (const v of voters) tally.set(v.personId, (tally.get(v.personId) ?? 0) + 1);
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  const [top, topCount] = ranked[0];

  const out: Callout[] = [];

  // Tout le monde a voté, et tout le monde a trouvé. Un absent qui n'a pas voté ne compte pas :
  // la manche ne l'attendait pas.
  const expected = players.filter((p) => !p.absent || voters.some((v) => v.playerId === p.id)).length;
  if (n === expected && right.length === n) {
    out.push({ id: "perfect", word: "PERFECT", line: "Tout le monde a trouvé", tone: "gold" });
  }

  // Personne n'a trouvé, et la majorité (au moins 3 personnes) est tombée dans le même piège.
  if (right.length === 0 && topCount >= Math.max(3, Math.ceil(n / 2))) {
    out.push({ id: "wtf", word: "WTF ??", line: `${topCount} sur ${n} ont cru que c'était ${personName(top)}`, tone: "red" });
  }

  // Chacun a voté pour quelqu'un de différent.
  if (n >= 3 && topCount === 1) {
    const line = right.length === 0 ? `Personne n'a trouvé, ${n} réponses différentes` : `${n} votes, ${n} réponses différentes`;
    out.push({ id: "chaos", word: "CHAOS", line, tone: "purple" });
  }

  // Personne n'a trouvé, sans piège commun ni réponses toutes différentes (dernier recours, sinon
  // MYSTERY volerait la place de WTF ?? et CHAOS, plus précis).
  if (right.length === 0 && !out.some((c) => c.id === "wtf" || c.id === "chaos")) {
    out.push({ id: "mystery", word: "MYSTERY", line: "Personne n'a trouvé", tone: "purple" });
  }

  // Une seule bonne réponse au milieu des autres : MASTERCLASS si c'est quelqu'un d'autre,
  // « T'ÉCOUTES ÇA ? » si c'est le propriétaire qui a reconnu son morceau et personne d'autre.
  if (right.length === 1 && n >= 3) {
    const who = nameOf(right[0].playerId);
    const ownOnly = reveal.owners.includes(personOfPlayer(right[0].playerId) ?? "");
    if (ownOnly) {
      const line = who === "toi" ? "Personne d'autre que toi ne l'a reconnu" : `Personne d'autre que ${who} ne l'a reconnu`;
      out.push({ id: "tecoutes", word: "T'ÉCOUTES ÇA ?", line, tone: "pink" });
    } else {
      const line = who === "toi" ? "Tu es le seul à avoir trouvé" : `Seul ${who} a trouvé`;
      out.push({ id: "masterclass", word: "MASTERCLASS", line, tone: "cyan" });
    }
  }

  // Un propriétaire a voté pour quelqu'un d'autre que lui : il n'a pas reconnu son morceau.
  const lost = voters.filter((v) => {
    const own = personOfPlayer(v.playerId);
    return own !== undefined && reveal.owners.includes(own) && v.personId !== own;
  });
  if (lost.length > 0) {
    const names = lost.map((v) => nameOf(v.playerId));
    const line =
      names.length === 1 && names[0] === "toi"
        ? "Tu n'as pas reconnu ton propre morceau"
        : names.length > 1
          ? `${listNames(names)} n'ont pas reconnu leur propre morceau`
          : `${names[0]} n'a pas reconnu son propre morceau`;
    out.push({ id: "looser", word: "LOOSER", line, tone: "orange" });
  }

  // Presque tout le monde a trouvé.
  if (n >= 3 && right.length / n >= 0.7) {
    out.push({ id: "obvious", word: "OBVIOUS", line: `${right.length} sur ${n} ont trouvé`, tone: "green" });
  }

  // Une bonne réponse éclair.
  const fastest = [...right].sort((a, b) => a.ms - b.ms)[0];
  if (fastest && fastest.ms < FLASH_MS) {
    const who = nameOf(fastest.playerId);
    const seconds = (fastest.ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
    out.push({ id: "flash", word: "FLASH", line: `${who === "toi" ? "Tu as trouvé" : `${who} a trouvé`} en ${seconds} s`, tone: "cyan" });
  }

  return out;
}

/** L'annonce de la manche : la plus rare de celles qui s'appliquent, ou rien. */
export function pickCallout(
  reveal: RevealView,
  players: PublicPlayer[],
  meId: string | null,
  personName: (personId: string) => string,
): Callout | null {
  const all = matchingCallouts(reveal, players, meId, personName);
  return all.sort((a, b) => RARITY[a.id] - RARITY[b.id])[0] ?? null;
}
