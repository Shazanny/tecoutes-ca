// Vérifie que la base Supabase a toutes les tables et colonnes de supabase/schema.sql.
//   npm run verifier-supabase
// À lancer après une mise à jour : si quelque chose manque, il faut relancer schema.sql
// dans Supabase > SQL Editor (il ne recrée que ce qui manque).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expectedSchema } from "../src/lib/schema-sql";
import { loadEnvLocal } from "./env-local";

loadEnvLocal();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.log("Supabase n'est pas configuré (.env.local) : le jeu utilise le stockage local, rien à vérifier.");
  process.exit(0);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const schema = expectedSchema(readFileSync(join(process.cwd(), "supabase", "schema.sql"), "utf8"));

async function main() {
  let missing = 0;
  for (const [table, cols] of schema) {
    const res = await db.from(table).select(cols.join(",")).limit(1);
    if (!res.error) {
      console.log(`  ✓ ${table} (${cols.length} colonnes)`);
      continue;
    }
    missing++;
    // On cherche colonne par colonne laquelle manque, pour un message précis.
    const absent: string[] = [];
    for (const c of cols) if ((await db.from(table).select(c).limit(1)).error) absent.push(c);
    const what = absent.length === cols.length ? "table absente" : `colonne${absent.length > 1 ? "s" : ""} absente${absent.length > 1 ? "s" : ""} : ${absent.join(", ")}`;
    console.log(`  ✗ ${table} : ${what}`);
  }
  if (missing) {
    console.log("\nRelance supabase/schema.sql dans Supabase > SQL Editor (il ne recrée que ce qui manque), puis relance ce script.");
    process.exit(1);
  }
  console.log("\nLa base Supabase est à jour.");
}

void main();
