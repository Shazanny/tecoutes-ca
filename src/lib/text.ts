// Normalisation de texte partagée entre le script CSV et le serveur.
// Sert à comparer des titres / artistes venant de sources différentes
// (Spotify, Deezer, Apple Music, YouTube) et à détecter les doublons.

const VERSION_WORDS =
  /\b(remaster(ed)?|radio|edit|version|mix|remix|live|mono|stereo|feat|ft|from|bande originale|soundtrack|ost|original|deluxe|bonus|acoustic|acoustique|instrumental|extended|slowed|sped|reverb|cover|explicit|single|demo|unplugged|pilule bleue|techno|hardstyle|reprise)\b/i;

/**
 * Accents « posés » sur une lettre (latin, grec, cyrillique) : on les enlève pour comparer.
 * Les autres signes combinants (dakuten japonais, voyelles du devanagari, harakat arabes…) font
 * partie de la lettre : on les garde, sinon ペルソナ deviendrait ヘルソナ.
 */
const DIACRITICS = /[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g;

/** Minuscules, sans accents, sans ponctuation, espaces simples. Garde les lettres non latines. */
export function fold(input: string): string {
  return input
    .normalize("NFKD")
    .replace(DIACRITICS, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’'`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Version compacte (sans espaces) pour comparer "S&M" et "S & M", "AC/DC" et "ACDC"… */
export function compact(input: string): string {
  return fold(input).replace(/\s+/g, "");
}

/** Enlève (feat. X), [Remastered], " - Radio Edit", "feat. X"… */
export function stripTitleNoise(title: string): string {
  let t = title;
  t = t.replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}|【[^】]*】/g, " ");
  t = t.replace(/\s(feat|ft|featuring)\.?\s.*$/i, " ");
  // " - Radio Edit", " - Remastered 2011", " - From 'Film'" : on coupe seulement si
  // la partie après le tiret ressemble à une mention de version.
  const parts = t.split(/\s[-–—]\s/);
  if (parts.length > 1) {
    const kept = [parts[0]];
    for (const p of parts.slice(1)) {
      if (VERSION_WORDS.test(p)) break;
      kept.push(p);
    }
    t = kept.join(" - ");
  }
  const cleaned = t.replace(/\s+/g, " ").trim();
  return cleaned || title.trim();
}

export function coreTitle(title: string): string {
  const core = fold(stripTitleNoise(title));
  return core || fold(title);
}

/** Barre oblique entre deux mots très courts : elle fait partie du nom (« AC/DC », « M/M »), ce n'est pas un séparateur. */
const NAME_SLASH = /(^|[\s,(])([\p{L}\p{N}]{1,3})\/([\p{L}\p{N}]{1,3})(?=$|[\s,)])/gu;
const KEEP = "\u2215"; // barre de division « ∕ », remise en « / » après le découpage

/** Premier artiste d'une liste "A, B & C feat. D". */
export function primaryArtist(artist: string): string {
  const protectedName = artist.replace(NAME_SLASH, `$1$2${KEEP}$3`);
  const first = protectedName.split(
    /\s*(?:,|;|\/|\s&\s|\s\+\s|\sfeat\.?\s|\sft\.?\s|\sfeaturing\s|\sx\s|\swith\s|\set\s|\s·\s)\s*/i,
  )[0];
  return (first || protectedName).trim().replaceAll(KEEP, "/");
}

/** Artiste principal normalisé (« The Weeknd feat. X » → « weeknd ») : sert à regrouper les titres d'un artiste. */
export function artistCore(artist: string): string {
  return fold(primaryArtist(artist)).replace(/^the /, "");
}

/** Clé de dédoublonnage : titre "nu" + premier artiste. */
export function trackKey(title: string, artist: string): string {
  return `${coreTitle(title)}|${artistCore(artist)}`;
}

/** Formes comparables d'un titre : titre nu, sans espaces, et partie avant le premier tiret. */
function titleVariants(title: string): string[] {
  const core = coreTitle(title);
  const head = fold(stripTitleNoise(title).split(/\s[-–—]\s/)[0]);
  return [core, core.replace(/\s/g, ""), head, head.replace(/\s/g, "")].filter((v) => v.length > 0);
}

export function titlesMatch(a: string, b: string): boolean {
  const va = titleVariants(a);
  const vb = new Set(titleVariants(b));
  return va.some((v) => vb.has(v));
}

export function artistsMatch(a: string, b: string): boolean {
  const pa = artistCore(a);
  const pb = artistCore(b);
  if (!pa || !pb) return false;
  if (pa === pb) return true;
  if (pa.replace(/\s/g, "") === pb.replace(/\s/g, "")) return true;
  const fa = ` ${fold(a)} `;
  const fb = ` ${fold(b)} `;
  return fa.includes(` ${pb} `) || fb.includes(` ${pa} `);
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}
