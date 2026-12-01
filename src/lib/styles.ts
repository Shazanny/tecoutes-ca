// Grandes familles de styles, pour filtrer une partie (« que du rap », « rock et metal »…) et la
// bibliothèque. Deezer donne les styles d'un album (« Rap/Hip Hop », « Metal », « Variété française »…),
// en français ou en anglais selon les cas : on les range dans ces familles par mots-clés.
// Sans dépendance serveur : utilisé aussi par le navigateur.

import { fold } from "./text";

export type StyleId = "rap" | "rnb" | "pop" | "rock" | "metal" | "electro" | "chanson" | "monde" | "jazz" | "bo";

export type StyleFamily = { id: StyleId; label: string; emoji: string; keywords: string[] };

export const STYLES: StyleFamily[] = [
  { id: "rap", label: "Rap / Hip-hop", emoji: "🎤", keywords: ["rap", "hip hop", "hiphop", "trap", "drill", "grime"] },
  { id: "rnb", label: "R&B / Soul / Funk", emoji: "💜", keywords: ["r and b", "rnb", "soul", "funk", "motown"] },
  { id: "pop", label: "Pop", emoji: "🍭", keywords: ["pop"] },
  { id: "rock", label: "Rock", emoji: "🎸", keywords: ["rock", "alternative", "alternatif", "indie", "punk", "grunge"] },
  { id: "metal", label: "Metal", emoji: "🤘", keywords: ["metal", "hardcore", "metalcore", "heavy"] },
  { id: "electro", label: "Électro / Dance", emoji: "🎧", keywords: ["electro", "dance", "house", "techno", "edm", "trance", "dubstep", "drum and bass"] },
  { id: "chanson", label: "Chanson / Variété", emoji: "🇫🇷", keywords: ["chanson", "variete", "french"] },
  {
    id: "monde",
    label: "Reggae / Afro / Latino",
    emoji: "🌍",
    keywords: ["reggae", "dancehall", "afro", "africa", "african", "africaine", "latin", "latino", "reggaeton", "brazil", "bresil", "arab", "arabe", "asia", "asian", "asiatique", "indian", "indienne", "world", "monde", "kompa", "zouk"],
  },
  { id: "jazz", label: "Jazz / Blues / Country", emoji: "🎷", keywords: ["jazz", "blues", "country", "folk"] },
  { id: "bo", label: "BO, jeux, classique", emoji: "🎬", keywords: ["film", "films", "game", "games", "jeux", "soundtrack", "bande", "classi", "kids", "jeunesse", "enfant", "opera"] },
];

const IDS = new Set<string>(STYLES.map((s) => s.id));

export function isStyleId(id: unknown): id is StyleId {
  return typeof id === "string" && IDS.has(id);
}

export function styleOf(id: StyleId): StyleFamily {
  return STYLES.find((s) => s.id === id)!;
}

/** Familles d'un style Deezer (« Rap/Hip Hop » → rap ; « Pop Rock » → pop et rock). */
export function stylesOfGenre(genre: string): StyleId[] {
  const words = ` ${fold(genre)}`;
  return STYLES.filter((s) => s.keywords.some((k) => words.includes(` ${k}`))).map((s) => s.id);
}

/** Familles d'un morceau, d'après tous les styles de son album. */
export function stylesOfGenres(genres: readonly string[] | null | undefined): Set<StyleId> {
  const out = new Set<StyleId>();
  for (const g of genres ?? []) for (const id of stylesOfGenre(g)) out.add(id);
  return out;
}

/** Le morceau entre-t-il dans la partie ? Sans filtre, oui ; avec, il faut au moins une famille commune. */
export function matchesStyles(genres: readonly string[] | null | undefined, wanted: readonly StyleId[]): boolean {
  if (wanted.length === 0) return true;
  const mine = stylesOfGenres(genres);
  return wanted.some((w) => mine.has(w));
}

/** Liste propre venue d'un navigateur : familles connues, sans doublon, dans l'ordre de STYLES. */
export function cleanStyles(input: unknown): StyleId[] {
  if (!Array.isArray(input)) return [];
  const set = new Set(input.filter(isStyleId));
  return STYLES.map((s) => s.id).filter((id) => set.has(id));
}

/** « Rap / Hip-hop et Rock » pour les notes de partie. */
export function stylesLabel(ids: readonly StyleId[]): string {
  const labels = ids.map((id) => styleOf(id).label);
  return labels.length <= 1 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} et ${labels.at(-1)}`;
}
