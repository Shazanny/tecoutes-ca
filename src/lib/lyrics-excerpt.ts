// Mode difficile : choisir quelques lignes de paroles et cacher le titre et l'artiste.
// Sans dépendance serveur : testé dans lyrics-excerpt.test.ts.

import { fold, primaryArtist, stripTitleNoise } from "./text";
import type { LyricPart } from "./types";

/** Nombre de lignes montrées, et longueur maximale de l'extrait (les couplets de rap sont longs). */
export const EXCERPT_LINES = 4;
export const EXCERPT_MAX_CHARS = 260;

/** Lignes utiles : sans lignes vides ni repères comme « [Refrain] » ou « (x2) ». */
export function lyricLines(plain: string): string[] {
  return plain
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0 && !/^\[[^\]]*\]$/.test(l) && !/^\(?x\d+\)?$/i.test(l));
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Extrait de quelques lignes consécutives, toujours le même pour une même graine (tous les PC voient
 * le même). On évite le tout début (souvent une intro parlée) et on raccourcit si les lignes sont longues.
 */
export function pickExcerpt(lines: string[], seed: string, size = EXCERPT_LINES, maxChars = EXCERPT_MAX_CHARS): string[] {
  if (lines.length <= size) return trimToChars(lines, maxChars);
  const lo = Math.min(Math.floor(lines.length * 0.15), lines.length - size);
  const hi = lines.length - size;
  const starts = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  // Une fenêtre où toutes les lignes sont identiques (« na na na ») n'apprend rien : on la saute.
  const varied = starts.filter((s) => new Set(lines.slice(s, s + size).map(fold)).size > 1);
  const pool = varied.length ? varied : starts;
  const start = pool[hash(seed) % pool.length];
  return trimToChars(lines.slice(start, start + size), maxChars);
}

function trimToChars(lines: string[], maxChars: number): string[] {
  const out: string[] = [];
  let total = 0;
  for (const l of lines) {
    if (out.length > 0 && total + l.length > maxChars) break;
    out.push(l);
    total += l.length;
  }
  return out;
}

/** Mots à cacher : le titre (sans « feat. », « Remastered »…) et le premier artiste, en expressions entières. */
export function hiddenPhrases(title: string, artist: string): string[][] {
  const phrases = [fold(stripTitleNoise(title)), fold(primaryArtist(artist)).replace(/^the /, "")];
  return phrases.filter((p) => p.length >= 2).map((p) => p.split(" "));
}

const WORD = /[\p{L}\p{N}'’]+/gu;

/**
 * Découpe une ligne en morceaux visibles et cachés. Une expression n'est cachée que si tous ses mots
 * se suivent : pour « Life Will Change », « will » seul reste visible ailleurs dans le texte.
 */
export function maskLine(line: string, phrases: string[][]): LyricPart[] {
  const words = [...line.matchAll(WORD)].map((m) => ({ start: m.index, end: m.index + m[0].length, folded: fold(m[0]) }));
  // Un mot comme « qu'il » devient « quil » : on compare mot à mot sur la forme pliée.
  const hidden: { start: number; end: number }[] = [];
  for (let i = 0; i < words.length; i++) {
    for (const phrase of phrases) {
      if (i + phrase.length > words.length) continue;
      if (phrase.every((w, k) => words[i + k].folded === w)) {
        hidden.push({ start: words[i].start, end: words[i + phrase.length - 1].end });
        i += phrase.length - 1;
        break;
      }
    }
  }
  const parts: LyricPart[] = [];
  let at = 0;
  for (const h of hidden) {
    if (h.start > at) parts.push({ text: line.slice(at, h.start) });
    parts.push({ text: line.slice(h.start, h.end), hidden: true });
    at = h.end;
  }
  if (at < line.length) parts.push({ text: line.slice(at) });
  return parts;
}

/** Extrait prêt à afficher : lignes choisies, titre et artiste cachés. */
export function buildExcerpt(plain: string, title: string, artist: string, seed: string): LyricPart[][] | null {
  const lines = lyricLines(plain);
  if (lines.length < 2) return null;
  const phrases = hiddenPhrases(title, artist);
  return pickExcerpt(lines, seed).map((l) => maskLine(l, phrases));
}

/** Pendant le vote, le texte des mots cachés n'est pas envoyé : seulement leur longueur. */
export function redact(lines: LyricPart[][]): LyricPart[][] {
  return lines.map((parts) => parts.map((p) => (p.hidden ? { text: "", hidden: true, size: p.text.length } : p)));
}
