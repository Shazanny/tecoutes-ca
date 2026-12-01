// Grandes familles de styles, pour filtrer une partie (« que du rap », « rock et metal »…) et la
// bibliothèque. Deux sources, rangées dans ces familles par mots-clés :
// - MusicBrainz (source principale) : les styles d'un ARTISTE, votés par la communauté
//   (« industrial rock » ×11, « industrial metal » ×10…). Fiable, mais pas tous les artistes y sont.
// - Deezer (secours) : le style de l'ALBUM, choisi par la maison de disques. Incohérent d'un album à
//   l'autre (Marilyn Manson y est « Rock », « Metal », « Alternative »… et « Pop » pour un album).
// Sans dépendance serveur : utilisé aussi par le navigateur.

import { fold } from "./text";

export type StyleId = "rap" | "rnb" | "pop" | "rock" | "metal" | "electro" | "chanson" | "monde" | "jazz" | "bo";

export type StyleFamily = { id: StyleId; label: string; emoji: string; keywords: string[] };

export const STYLES: StyleFamily[] = [
  { id: "rap", label: "Rap / Hip-hop", emoji: "🎤", keywords: ["rap", "hip hop", "hiphop", "trap", "drill", "grime"] },
  { id: "rnb", label: "R&B / Soul / Funk", emoji: "💜", keywords: ["r and b", "rnb", "soul", "funk", "motown"] },
  {
    id: "pop",
    label: "Pop",
    emoji: "🍭",
    // « Musique asiatique » chez Deezer, c'est surtout de la K-pop et de la J-pop.
    keywords: ["pop", "electropop", "synthpop", "britpop", "kpop", "jpop", "europop", "variete internationale", "asia", "asian", "asiatique"],
  },
  { id: "rock", label: "Rock", emoji: "🎸", keywords: ["rock", "alternative", "alternatif", "indie", "punk", "grunge"] },
  { id: "metal", label: "Metal", emoji: "🤘", keywords: ["metal", "hardcore", "metalcore", "heavy"] },
  { id: "electro", label: "Électro / Dance", emoji: "🎧", keywords: ["electro", "dance", "house", "techno", "edm", "trance", "dubstep", "drum and bass", "indietronica", "trip hop", "synthwave"] },
  { id: "chanson", label: "Chanson / Variété", emoji: "🇫🇷", keywords: ["chanson", "variete"] },
  {
    id: "monde",
    label: "Monde (reggae, afro, latino)",
    emoji: "🌍",
    keywords: ["reggae", "dancehall", "afro", "africa", "african", "africaine", "latin", "latino", "reggaeton", "brazil", "bresil", "arab", "arabe", "indian", "indienne", "world", "monde", "kompa", "zouk"],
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

/**
 * Famille d'un style simple : c'est le DERNIER mot-clé qui décide, comme en anglais où le dernier
 * mot est le genre et les autres le précisent (« indie pop » → pop, « pop rap » → rap,
 * « alternative metal » → metal, « electropop » → pop).
 */
function familyOfPart(part: string): StyleId | null {
  const words = ` ${fold(part)}`;
  let best: { id: StyleId; end: number; len: number } | null = null;
  for (const s of STYLES) {
    for (const k of s.keywords) {
      for (let i = words.indexOf(` ${k}`); i >= 0; i = words.indexOf(` ${k}`, i + 1)) {
        const end = i + 1 + k.length;
        if (!best || end > best.end || (end === best.end && k.length > best.len)) best = { id: s.id, end, len: k.length };
      }
    }
  }
  return best?.id ?? null;
}

/** Familles d'un style (« Rap/Hip Hop » → rap ; « Rock/Metal » → rock et metal ; « Pop Rock » → rock). */
export function stylesOfGenre(genre: string): StyleId[] {
  const out = new Set<StyleId>();
  for (const part of genre.split("/")) {
    const id = familyOfPart(part);
    if (id) out.add(id);
  }
  return STYLES.map((s) => s.id).filter((id) => out.has(id));
}

/** Un style voté sur MusicBrainz pour un artiste, avec son nombre de votes. */
export type ArtistTag = { name: string; count: number };

/**
 * Familles d'un artiste d'après ses styles MusicBrainz : chaque style vote pour sa famille avec son
 * nombre de votes, et on garde les familles qui ont plus de la moitié des voix de la première
 * (Marilyn Manson : metal et rock, pas l'« industrial » ni le « drum and bass » isolés).
 * Triées de la plus votée à la moins votée. [] : rien d'exploitable.
 */
export function familiesFromTags(tags: readonly ArtistTag[] | null | undefined): StyleId[] {
  const score = new Map<StyleId, number>();
  // Artiste bien renseigné : les styles à un seul vote sont du bruit (Orelsan : « trance », « dubstep »…
  // à 1 vote chacun ne font pas de lui un artiste électro). Peu renseigné (PNL : « rap » ×1), on garde tout.
  const wellKnown = (tags ?? []).some((t) => t.count >= 4);
  for (const t of tags ?? []) {
    if (t.count < 0) continue; // vote négatif : la communauté dit « pas ça »
    if (wellKnown && t.count <= 1) continue;
    const w = Math.max(t.count, 0.5);
    for (const id of stylesOfGenre(t.name)) score.set(id, (score.get(id) ?? 0) + w);
  }
  const max = Math.max(0, ...score.values());
  if (max === 0) return [];
  return [...score]
    .filter(([, n]) => n === max || n > max / 2)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

/** Le style le plus voté qui entre dans une famille (« industrial rock »), pour l'affichage. */
export function topTag(tags: readonly ArtistTag[] | null | undefined): string | null {
  const best = [...(tags ?? [])].filter((t) => t.count >= 0 && stylesOfGenre(t.name).length > 0).sort((a, b) => b.count - a.count)[0];
  return best?.name ?? null;
}

/** Familles d'un titre : celles de son artiste sur MusicBrainz, sinon le style Deezer de son album. */
export function trackStyles(artistTags: readonly ArtistTag[] | null | undefined, albumGenres: readonly string[] | null | undefined): Set<StyleId> {
  const fromArtist = familiesFromTags(artistTags);
  return fromArtist.length > 0 ? new Set(fromArtist) : stylesOfGenres(albumGenres);
}

/** Styles MusicBrainz gardés dans le cache (colonne genres) : « nom<TAB>votes ». */
export function encodeTags(tags: readonly ArtistTag[]): string[] {
  return tags.map((t) => `${t.name}\t${t.count}`);
}

export function decodeTags(list: readonly string[] | null | undefined): ArtistTag[] {
  return (list ?? []).map((x) => {
    const i = x.lastIndexOf("\t");
    return i < 0 ? { name: x, count: 1 } : { name: x.slice(0, i), count: Number(x.slice(i + 1)) || 0 };
  });
}

/** Familles d'un morceau, d'après tous les styles de son album. */
export function stylesOfGenres(genres: readonly string[] | null | undefined): Set<StyleId> {
  const out = new Set<StyleId>();
  for (const g of genres ?? []) for (const id of stylesOfGenre(g)) out.add(id);
  return out;
}

/** Ces familles entrent-elles dans la partie ? Sans filtre, oui ; avec, il en faut une en commun. */
export function matchesFamilies(families: ReadonlySet<StyleId> | readonly StyleId[], wanted: readonly StyleId[]): boolean {
  if (wanted.length === 0) return true;
  const set = families instanceof Set ? families : new Set(families);
  return wanted.some((w) => set.has(w));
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
