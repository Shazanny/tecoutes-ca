// Faux Deezer, sans réseau : répond comme l'API Deezer à partir d'un catalogue fictif
// (data/fixtures/faux-catalogue.json). Activé par QE_FAUX_DEEZER=1, pour :
// - les tests du moteur de partie (tests/moteur.test.ts) ;
// - la simulation hors ligne (SIM_HORS_LIGNE=1 make simulation).
// Les extraits sont une seconde de silence, les pochettes des carrés de couleur.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fold } from "./text";

export type FakeTrack = { id: number; title: string; artist: string; album: string; genre: string; isrc: string };

let catalog: FakeTrack[] | null = null;

export function fakeCatalog(): FakeTrack[] {
  catalog ??= (JSON.parse(readFileSync(join(process.cwd(), "data", "fixtures", "faux-catalogue.json"), "utf8")) as { tracks: FakeTrack[] }).tracks;
  return catalog;
}

/** Une seconde de silence en WAV (8 kHz, 8 bits, mono), pour que le navigateur ait quelque chose à jouer. */
const SILENCE = (() => {
  const samples = 8000;
  const buf = Buffer.alloc(44 + samples, 128);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(8000, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples, 40);
  return `data:audio/wav;base64,${buf.toString("base64")}`;
})();

const COLORS: Record<string, string> = { Pop: "#ec4899", Rock: "#f97316", "Rap/Hip Hop": "#facc15", Electro: "#3b82f6", "R&B": "#a855f7", Alternative: "#14b8a6" };

function cover(t: FakeTrack): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${COLORS[t.genre] ?? "#888"}"/><text x="50" y="62" font-size="38" font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="#fff">${t.artist.slice(0, 2).toUpperCase()}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function raw(t: FakeTrack) {
  const c = cover(t);
  return { id: t.id, readable: true, title: t.title, title_short: t.title, isrc: t.isrc, preview: SILENCE, artist: { name: t.artist }, album: { id: t.id, title: t.album, cover_medium: c, cover_big: c } };
}

/** Même forme de réponse que https://api.deezer.com/<path>. */
export function fakeDeezer(path: string, params?: Record<string, string>): unknown {
  const tracks = fakeCatalog();
  let m = path.match(/^track\/(\d+)$/);
  if (m) {
    const t = tracks.find((x) => x.id === Number(m![1]));
    return t ? raw(t) : { error: { code: 800, message: "no data" } };
  }
  m = path.match(/^track\/isrc:(.+)$/);
  if (m) {
    const t = tracks.find((x) => x.isrc === decodeURIComponent(m![1]));
    return t ? raw(t) : { error: { code: 800, message: "no data" } };
  }
  m = path.match(/^album\/(\d+)$/);
  if (m) {
    const t = tracks.find((x) => x.id === Number(m![1]));
    return t ? { id: t.id, title: t.album, genre_id: 0, genres: { data: [{ id: 0, name: t.genre }] } } : { error: { code: 800 } };
  }
  if (path === "search") {
    // Recherche souple : tous les mots de la requête (sans « track:"…" ») dans « titre artiste ».
    const words = fold((params?.q ?? "").replace(/\w+:/g, " ")).split(" ").filter(Boolean);
    const limit = Number(params?.limit ?? 25);
    const data = tracks.filter((t) => words.every((w) => fold(`${t.title} ${t.artist}`).includes(w))).slice(0, limit).map(raw);
    return { data, total: data.length };
  }
  return { error: { code: 800, message: `faux Deezer : ${path} inconnu` } };
}
