// Déplace la bibliothèque d'un joueur de data/players/<id>/ (dans git) vers son profil (hors git).
//   npm run migrer-bibliotheques              → état de chacun, sans rien changer
//   npm run migrer-bibliotheques -- lenny     → migre Lenny (plusieurs noms possibles)
//
// Chaque CSV devient un fichier importé du profil, exactement comme « Ajouter des musiques ».
// Le script ne supprime rien : une fois la migration vérifiée dans le jeu, retirer le dossier avec
//   git rm -r data/players/<id>   puis   npm run normalize
// L'historique git garde les anciens CSV : le dépôt doit rester privé.
// Le profil doit être protégé par un mot de passe (sinon personne ne pourrait voir ses musiques).

import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadEnvLocal } from "./env-local";

loadEnvLocal();

async function main() {
  // Import dynamique : le stockage lit QE_DATA_DIR et les clés Supabase au chargement.
  const { importFile, mergeTracks } = await import("../src/lib/import");
  const { builtinPersons, computeLibraryCount } = await import("../src/lib/persons");
  const { getStore } = await import("../src/lib/store");
  const { dataDir } = await import("../src/lib/paths");
  const store = getStore();
  const playersDir = dataDir("players");
  const wanted = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const persons = builtinPersons();
  const ids = existsSync(playersDir) ? readdirSync(playersDir).filter((d) => statSync(join(playersDir, d)).isDirectory()).sort() : [];

  console.log(`\nBibliothèques dans ${playersDir} (stockage : ${store.kind === "supabase" ? "Supabase" : "local"})\n`);
  for (const id of ids) {
    const csvs = readdirSync(join(playersDir, id)).filter((f) => /\.(csv|tsv|txt)$/i.test(f)).sort();
    const name = persons.find((p) => p.id === id)?.name ?? id;
    const account = await store.getAccount(id);
    const files = await store.listLibraryFiles(id);
    const done = csvs.filter((f) => files.some((x) => x.filename === `origine – ${f}`));
    const state = !csvs.length
      ? "aucun CSV"
      : done.length === csvs.length
        ? "déjà migré : le dossier peut être retiré"
        : !account
          ? "profil pas encore protégé par un mot de passe : qu'il se connecte une fois au jeu"
          : `${csvs.length - done.length} CSV à migrer`;
    console.log(`• ${name} (${id}) : ${state}`);

    if (!wanted.includes(id) || !csvs.length || !account) continue;
    for (const f of csvs) {
      if (done.includes(f)) continue;
      const { tracks, report } = importFile(f, new Uint8Array(readFileSync(join(playersDir, id, f))));
      const { tracks: unique, duplicates } = mergeTracks([tracks]);
      const skipped = duplicates ? { ...report.skipped, "doublons (même titre et même artiste)": duplicates } : report.skipped;
      await store.saveLibraryFile({
        id: randomUUID(),
        account_id: id,
        filename: `origine – ${f}`,
        tracks: unique,
        report: { encoding: report.encoding, rows: report.rows, kept: unique.length, skipped },
        uploaded_at: new Date().toISOString(),
      });
      console.log(`    ${f} → ${unique.length} titres dans son profil`);
    }
    await store.updateAccount(id, await computeLibraryCount(id));
    console.log(`    Vérifie dans le jeu (Mon profil), puis : git rm -r data/players/${id} && npm run normalize`);
  }
  for (const w of wanted.filter((w) => !ids.includes(w))) console.log(`• ${w} : pas de dossier data/players/${w}`);
  if (!wanted.length) console.log("\nPour migrer quelqu'un : npm run migrer-bibliotheques -- <id>");
  console.log("");
}

void main();
