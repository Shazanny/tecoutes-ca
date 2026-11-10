// Lecture des exports de bibliothèques (Spotify, Deezer, Apple Music, YouTube…)
// et conversion vers le format commun [{ title, artist }].

import { decodeEntities, trackKey } from "./text";

export type LibraryTrack = {
  title: string;
  artist: string;
  /** Code ISRC quand l'export le donne : permet une correspondance Deezer exacte. */
  isrc?: string;
  /** ID Deezer quand l'export vient de Deezer. */
  deezerId?: number;
};

export type ImportReport = {
  file: string;
  encoding: string;
  delimiter: string;
  rows: number;
  kept: number;
  skipped: Record<string, number>;
};

// ---------------------------------------------------------------------------
// Encodage

export function decodeBuffer(buf: Uint8Array): { text: string; encoding: string } {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: new TextDecoder("utf-8").decode(buf.subarray(3)), encoding: "UTF-8 (BOM)" };
  }
  if (buf[0] === 0xff && buf[1] === 0xfe) {
    return { text: new TextDecoder("utf-16le").decode(buf.subarray(2)), encoding: "UTF-16 LE (BOM)" };
  }
  if (buf[0] === 0xfe && buf[1] === 0xff) {
    return { text: new TextDecoder("utf-16be").decode(buf.subarray(2)), encoding: "UTF-16 BE (BOM)" };
  }
  // UTF-16 sans BOM : beaucoup d'octets nuls à une position sur deux.
  const sample = buf.subarray(0, Math.min(buf.length, 2000));
  let zeroEven = 0;
  let zeroOdd = 0;
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] === 0) {
      if (i % 2 === 0) zeroEven++;
      else zeroOdd++;
    }
  }
  if (zeroOdd > sample.length / 4) return { text: new TextDecoder("utf-16le").decode(buf), encoding: "UTF-16 LE" };
  if (zeroEven > sample.length / 4) return { text: new TextDecoder("utf-16be").decode(buf), encoding: "UTF-16 BE" };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(buf), encoding: "UTF-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(buf), encoding: "Windows-1252" };
  }
}

// ---------------------------------------------------------------------------
// CSV

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  let best = ",";
  let bestCount = -1;
  for (const d of ["\t", ";", ","]) {
    let count = 0;
    let quoted = false;
    for (const ch of firstLine) {
      if (ch === '"') quoted = !quoted;
      else if (ch === d && !quoted) count++;
    }
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

/** Parseur CSV RFC 4180 : guillemets, guillemets doublés, retours à la ligne dans les champs. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

// ---------------------------------------------------------------------------
// Colonnes

function headerKey(h: string): string {
  return h
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9()]+/g, " ")
    .trim();
}

const TITLE_HEADERS = ["track name", "track title", "title", "titre", "name", "nom", "song", "song name", "nom du morceau", "morceau", "chanson", "track"];
const ARTIST_HEADERS = ["artist name(s)", "artist name", "artist names", "artist", "artists", "artiste", "artistes", "artiste(s)", "interprete", "performer", "album artist", "artiste de l album"];

function findColumn(headers: string[], candidates: string[]): number {
  const keys = headers.map(headerKey);
  for (const c of candidates) {
    const i = keys.indexOf(c);
    if (i !== -1) return i;
  }
  return -1;
}

const ISRC_RE = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i;

// ---------------------------------------------------------------------------
// Titres YouTube : "Artiste - Titre (Official Video) | Blabla"


export function splitYoutubeTitle(raw: string): { title: string; artist: string } | null {
  let s = raw.replace(/\s+/g, " ").trim();
  // Artiste「Titre」 ou Artiste｢Titre｣
  const jp = s.match(/^(.+?)\s*[「｢『]([^」｣』]+)[」｣』]/);
  if (jp) return { artist: jp[1].trim(), title: jp[2].trim() };
  s = s.split(/\s\|\s|\s\/\/\s/)[0];
  const m = s.split(/\s[-–—]\s/);
  if (m.length < 2) return null;
  const artist = m[0].split(/\s·\s/)[0].trim();
  let title = m.slice(1).join(" - ");
  // On enlève les mentions (Official Video), (LIVE), [Monstercat Release]…
  // sauf celles qui changent le morceau (remix, feat.).
  // Parenthèses imbriquées, « (Album Version (Edited)) » : on part des plus internes.
  for (let prev = ""; prev !== title; ) {
    prev = title;
    title = title.replace(/\(([^()]*)\)|\[([^[\]]*)\]/g, (whole, a, b) => (/remix|feat|ft\./i.test(a ?? b ?? "") ? whole.replace(/^\(/, "\u0000").replace(/\)$/, "\u0001") : " "));
  }
  title = title.replace(/\u0000/g, "(").replace(/\u0001/g, ")");
  title = title.replace(/\s+/g, " ").trim();
  if (!artist || !title) return null;
  return { artist, title };
}

// ---------------------------------------------------------------------------

function clean(s: string | undefined): string {
  return decodeEntities((s ?? "").replace(/\s+/g, " ").trim());
}

const SKIP_TYPES = new Map([
  ["album", "albums (pas des titres)"],
  ["artist", "artistes (pas des titres)"],
  ["podcast", "podcasts"],
  ["episode", "épisodes de podcast"],
]);

export function importFile(
  name: string,
  buf: Uint8Array,
): { tracks: LibraryTrack[]; report: ImportReport } {
  const { text, encoding } = decodeBuffer(buf);
  const delimiter = detectDelimiter(text);
  const rows = parseCsv(text, delimiter);
  const report: ImportReport = { file: name, encoding, delimiter, rows: 0, kept: 0, skipped: {} };
  const skip = (reason: string) => {
    report.skipped[reason] = (report.skipped[reason] ?? 0) + 1;
  };
  const tracks: LibraryTrack[] = [];
  if (rows.length === 0) return { tracks, report };

  const headers = rows[0].map((h) => h.trim());
  const iTitle = findColumn(headers, TITLE_HEADERS);
  const iArtist = findColumn(headers, ARTIST_HEADERS);
  const keys = headers.map(headerKey);
  const iType = keys.indexOf("type");
  const iIsrc = keys.findIndex((k) => k === "isrc");
  const iDeezer = keys.findIndex((k) => k.includes("deezer") && k.includes("id"));
  if (iTitle === -1) {
    report.skipped["colonne titre introuvable"] = rows.length - 1;
    return { tracks, report };
  }

  for (let r = 1; r < rows.length; r++) {
    let row = rows[r];
    report.rows++;
    // Certains exports mettent toute la ligne entre guillemets :
    // "Titre,""Artiste"",""Album""…" → un seul champ qu'il faut re-découper.
    if (row.length < headers.length && row[0]?.includes(delimiter)) {
      const inner = parseCsv(row[0], delimiter)[0] ?? [];
      if (inner.length > headers.length) {
        // Le titre (non protégé) contenait lui-même des virgules.
        const extra = inner.length - headers.length;
        row = [inner.slice(0, extra + 1).join(delimiter), ...inner.slice(extra + 1)];
      } else row = inner;
    }
    const type = iType >= 0 ? clean(row[iType]).toLowerCase() : "";
    const skipType = SKIP_TYPES.get(type);
    if (skipType) {
      skip(skipType);
      continue;
    }
    let title = clean(row[iTitle]);
    let artist = iArtist >= 0 ? clean(row[iArtist]) : "";
    if (!title) {
      skip("titre manquant");
      continue;
    }
    if (!artist) {
      // Exports YouTube : pas de colonne artiste, tout est dans le titre.
      const yt = splitYoutubeTitle(title);
      if (!yt) {
        skip("artiste manquant");
        continue;
      }
      title = yt.title;
      artist = yt.artist;
    }
    if (/\.(mp3|m4a|wav|flac|ogg)$/i.test(title)) {
      skip("fichiers importés (pas sur Deezer)");
      continue;
    }
    const t: LibraryTrack = { title, artist };
    const isrc = iIsrc >= 0 ? clean(row[iIsrc]) : "";
    if (ISRC_RE.test(isrc)) t.isrc = isrc.toUpperCase();
    const dz = iDeezer >= 0 ? Number(clean(row[iDeezer])) : NaN;
    if (Number.isInteger(dz) && dz > 0) t.deezerId = dz;
    tracks.push(t);
    report.kept++;
  }
  return { tracks, report };
}

/** Fusionne plusieurs fichiers d'un même joueur et retire les doublons. */
export function mergeTracks(lists: LibraryTrack[][]): { tracks: LibraryTrack[]; duplicates: number } {
  const byKey = new Map<string, LibraryTrack>();
  let duplicates = 0;
  for (const list of lists) {
    for (const t of list) {
      const key = trackKey(t.title, t.artist);
      const existing = byKey.get(key);
      if (existing) {
        duplicates++;
        existing.isrc ??= t.isrc;
        existing.deezerId ??= t.deezerId;
      } else byKey.set(key, { ...t });
    }
  }
  return { tracks: [...byKey.values()], duplicates };
}
