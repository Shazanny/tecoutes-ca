// Lit supabase/schema.sql pour savoir quelles tables et colonnes le jeu attend.
// Sert à `npm run verifier-supabase` : la liste vient du schéma lui-même, elle ne peut pas
// se désynchroniser. Sans dépendance : testé dans schema-sql.test.ts.

/** Mots qui commencent une contrainte, pas une colonne, dans un « create table ». */
const CONSTRAINTS = new Set(["unique", "primary", "constraint", "check", "foreign", "exclude"]);

/** Tables et colonnes attendues : `create table if not exists`, puis `alter table … add column if not exists`. */
export function expectedSchema(sql: string): Map<string, string[]> {
  const tables = new Map<string, string[]>();
  const clean = sql.replace(/--[^\n]*/g, "");
  const add = (table: string, col: string) => {
    const cols = tables.get(table) ?? [];
    if (!cols.includes(col)) cols.push(col);
    tables.set(table, cols);
  };

  for (const m of clean.matchAll(/create table if not exists\s+(\w+)\s*\(([\s\S]*?)\n\);/gi)) {
    const [, table, body] = m;
    tables.set(table, tables.get(table) ?? []);
    // Une définition par ligne : on ignore les contraintes et les lignes vides.
    for (const line of body.split("\n")) {
      const word = line.trim().split(/\s+/)[0]?.replace(/[(,]/g, "").toLowerCase();
      if (!word || CONSTRAINTS.has(word)) continue;
      add(table, word);
    }
  }
  for (const m of clean.matchAll(/alter table\s+(\w+)\s+add column if not exists\s+(\w+)/gi)) {
    add(m[1], m[2].toLowerCase());
  }
  return tables;
}
