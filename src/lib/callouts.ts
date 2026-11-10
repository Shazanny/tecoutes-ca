// Annonces style arcade à la révélation (« OBVIOUS », « MASTERCLASS »…), choisies d'après les votes.
// Une seule annonce par manche : la première règle qui s'applique, dans l'ordre ci-dessous.

import { NO_VOTE } from "./scoring";
import type { PublicPlayer, RevealView } from "./types";

export type CalloutTone = "gold" | "green" | "red" | "purple" | "cyan" | "orange";

export type Callout = {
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

export function pickCallout(
  reveal: RevealView,
  players: PublicPlayer[],
  meId: string | null,
  personName: (personId: string) => string,
): Callout | null {
  const nameOf = (playerId: string) =>
    playerId === meId ? "toi" : (players.find((p) => p.id === playerId)?.pseudo ?? "quelqu'un");
  const personOfPlayer = (playerId: string) => players.find((p) => p.id === playerId)?.personId;

  const voters = reveal.votes.filter((v) => v.personId !== NO_VOTE);
  const n = voters.length;
  if (n < 2) return null;
  const right = voters.filter((v) => reveal.owners.includes(v.personId));

  // Votes par personne choisie, du plus voté au moins voté.
  const tally = new Map<string, number>();
  for (const v of voters) tally.set(v.personId, (tally.get(v.personId) ?? 0) + 1);
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);

  // 1. Tout le monde a voté, et tout le monde a trouvé.
  if (n === players.length && right.length === n) {
    return { word: "PERFECT", line: "Tout le monde a trouvé", tone: "gold" };
  }

  // 2. Personne n'a trouvé : la majorité est tombée dans le même piège, chacun a dit autre chose, ou c'est le flou.
  if (right.length === 0) {
    const [decoy, count] = ranked[0];
    if (count >= Math.max(2, Math.ceil(n / 2))) {
      return { word: "WTF ??", line: `${count} sur ${n} ont cru que c'était ${personName(decoy)}`, tone: "red" };
    }
    if (n >= 3 && count === 1) {
      return { word: "CHAOS", line: `Personne n'a trouvé, ${n} réponses différentes`, tone: "purple" };
    }
    return { word: "MYSTERY", line: "Personne n'a trouvé", tone: "purple" };
  }

  // 3. Une seule bonne réponse au milieu des autres.
  if (right.length === 1 && n >= 3) {
    const who = nameOf(right[0].playerId);
    return { word: "MASTERCLASS", line: who === "toi" ? "Tu es le seul à avoir trouvé" : `Seul ${who} a trouvé`, tone: "cyan" };
  }

  // 4. Un propriétaire a voté pour quelqu'un d'autre que lui : il n'a pas reconnu son morceau.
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
    return { word: "LOOSER", line, tone: "orange" };
  }

  // 5. Presque tout le monde a trouvé.
  if (n >= 3 && right.length / n >= 0.7) {
    return { word: "OBVIOUS", line: `${right.length} sur ${n} ont trouvé`, tone: "green" };
  }

  // 6. Une bonne réponse éclair.
  const fastest = [...right].sort((a, b) => a.ms - b.ms)[0];
  if (fastest && fastest.ms < FLASH_MS) {
    const who = nameOf(fastest.playerId);
    const seconds = (fastest.ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
    return { word: "FLASH", line: `${who === "toi" ? "Tu as trouvé" : `${who} a trouvé`} en ${seconds} s`, tone: "cyan" };
  }

  return null;
}
