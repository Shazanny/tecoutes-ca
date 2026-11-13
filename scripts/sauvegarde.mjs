// Sauvegarde des données qui ne sont pas dans git : profils (mots de passe chiffrés, photos, musiques
// importées, statistiques) et parties en cours.
//   npm run sauvegarde            → sauvegardes/AAAA-MM-JJ_HHhMM/
//   npm run sauvegarde -- --garder 10   → ne garde que les 10 sauvegardes les plus récentes
// Restaurer : arrêter le serveur, puis recopier le contenu d'une sauvegarde dans data/.
// Avec Supabase, les données sont dans Supabase : ce script ne sauvegarde que les fichiers locaux.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = process.cwd();
const data = process.env.QE_DATA_DIR ? resolve(process.env.QE_DATA_DIR) : join(root, "data");
const outRoot = join(root, "sauvegardes");
const keepArg = process.argv.indexOf("--garder");
const keep = keepArg !== -1 ? Number(process.argv[keepArg + 1]) : null;

const pad = (n) => String(n).padStart(2, "0");
const d = new Date();
const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}h${pad(d.getMinutes())}`;
const out = join(outRoot, stamp);

/** Taille d'un dossier, en octets. */
function size(path) {
  const st = statSync(path);
  if (!st.isDirectory()) return st.size;
  return readdirSync(path).reduce((n, f) => n + size(join(path, f)), 0);
}

/** Copie cohérente d'une base SQLite, même pendant une partie (VACUUM INTO). */
function copySqlite(src, dst) {
  try {
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const db = new DatabaseSync(src, { readOnly: true });
    db.exec(`VACUUM INTO '${dst.replaceAll("'", "''")}'`);
    db.close();
    return true;
  } catch {
    return false;
  }
}

const copied = [];
mkdirSync(out, { recursive: true });
for (const name of ["accounts", "local-db"]) {
  const src = join(data, name);
  if (!existsSync(src)) continue;
  cpSync(src, join(out, name), { recursive: true });
  copied.push(name);
}
// Base SQLite éventuelle (stockage local en SQLite) : copiée proprement, pas fichier par fichier.
for (const f of existsSync(data) ? readdirSync(data) : []) {
  if (!/\.sqlite$/.test(f)) continue;
  const ok = copySqlite(join(data, f), join(out, f));
  if (!ok) cpSync(join(data, f), join(out, f));
  copied.push(f);
}

if (copied.length === 0) {
  rmSync(out, { recursive: true, force: true });
  console.log(`Rien à sauvegarder dans ${relative(root, data) || data} (pas encore de profil ni de partie).`);
  process.exit(0);
}

const ko = Math.round(size(out) / 1024);
console.log(`Sauvegarde : ${relative(root, out)} (${copied.join(", ")}, ${ko.toLocaleString("fr-FR")} Ko)`);
if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
  console.log("Supabase est configuré : les profils en ligne sont dans Supabase, pas dans cette sauvegarde.");
}

if (keep && keep > 0) {
  const all = readdirSync(outRoot).filter((f) => /^\d{4}-\d{2}-\d{2}_\d{2}h\d{2}$/.test(f)).sort();
  for (const old of all.slice(0, Math.max(0, all.length - keep))) {
    rmSync(join(outRoot, old), { recursive: true, force: true });
    console.log(`Ancienne sauvegarde supprimée : sauvegardes/${old}`);
  }
}
console.log("Pense à copier ce dossier ailleurs (clé USB, cloud) : une sauvegarde sur le même disque ne protège pas d'une panne.");
