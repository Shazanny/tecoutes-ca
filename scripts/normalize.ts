// Normalise les exports CSV de chaque joueur :
//   data/players/<id>/*.csv  →  data/generated/<id>.json  ([{ title, artist }])
// Lancé automatiquement avant `next build` et `next dev`, ou à la main : npm run normalize
// Options : --src <dossier des joueurs> --out <dossier de sortie>

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { importFile, mergeTracks, type ImportReport } from "../src/lib/import";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const root = process.cwd();
const srcDir = resolve(root, arg("--src", "data/players"));
const outDir = resolve(root, arg("--out", "data/generated"));

if (!existsSync(srcDir)) {
  console.error(`Dossier introuvable : ${srcDir}`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const index: Record<string, { count: number; files: string[] }> = {};
const players = readdirSync(srcDir).filter((d) => statSync(join(srcDir, d)).isDirectory()).sort();

console.log(`\nNormalisation des bibliothèques (${players.length} joueurs)\n`);

for (const player of players) {
  const dir = join(srcDir, player);
  const files = readdirSync(dir).filter((f) => /\.(csv|txt|tsv)$/i.test(f)).sort();
  const outFile = join(outDir, `${player}.json`);
  if (files.length === 0) {
    if (existsSync(outFile)) rmSync(outFile);
    console.log(`• ${player} : aucun fichier CSV (import depuis son profil, ou choix des morceaux dans le salon)\n`);
    continue;
  }

  const reports: ImportReport[] = [];
  const lists = files.map((f) => {
    const { tracks, report } = importFile(f, readFileSync(join(dir, f)));
    reports.push(report);
    return tracks;
  });
  const { tracks, duplicates } = mergeTracks(lists);
  writeFileSync(outFile, JSON.stringify(tracks, null, 0));
  index[player] = { count: tracks.length, files };

  const rows = reports.reduce((n, r) => n + r.rows, 0);
  console.log(`• ${player} : ${rows} lignes lues → ${tracks.length} titres gardés`);
  for (const r of reports) {
    const delim = r.delimiter === "\t" ? "tabulation" : `"${r.delimiter}"`;
    console.log(`    ${r.file} (${r.encoding}, séparateur ${delim}) : ${r.rows} lignes, ${r.kept} titres`);
  }
  const skipped: Record<string, number> = {};
  for (const r of reports) for (const [k, v] of Object.entries(r.skipped)) skipped[k] = (skipped[k] ?? 0) + v;
  if (duplicates) skipped["doublons (même titre et même artiste)"] = duplicates;
  const entries = Object.entries(skipped);
  if (entries.length) {
    console.log(`    ignorées : ${entries.map(([k, v]) => `${v} ${k}`).join(", ")}`);
  }
  console.log("");
}

// Bibliothèques générées pour quelqu'un dont le dossier a été supprimé : on les retire aussi.
for (const f of readdirSync(outDir)) {
  if (f.endsWith(".json") && f !== "index.json" && !players.includes(f.slice(0, -5))) {
    rmSync(join(outDir, f));
    console.log(`• ${f.slice(0, -5)} : plus de dossier dans ${srcDir}, bibliothèque retirée\n`);
  }
}

writeFileSync(join(outDir, "index.json"), JSON.stringify({ generatedAt: new Date().toISOString(), players: index }, null, 2));
console.log(`Fichiers écrits dans ${outDir}\n`);
