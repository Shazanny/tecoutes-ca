import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { expectedSchema } from "./schema-sql";

test("tables et colonnes d'un create table, sans les contraintes ni les commentaires", () => {
  const sql = `
-- un commentaire
create table if not exists players (
  id uuid primary key,
  room_id uuid not null references rooms(id) on delete cascade,
  person_id text not null, -- la personne
  unique (room_id, person_id)
);
alter table players add column if not exists seen_at bigint;
alter table players add column if not exists seen_at bigint;
`;
  assert.deepEqual([...expectedSchema(sql)], [["players", ["id", "room_id", "person_id", "seen_at"]]]);
});

test("le vrai schéma : les tables du jeu et leurs colonnes ajoutées après coup", () => {
  const schema = expectedSchema(readFileSync(join(process.cwd(), "supabase", "schema.sql"), "utf8"));
  for (const table of ["rooms", "players", "picks", "tracks", "votes", "deezer_cache", "accounts", "account_files", "account_avatars", "room_signals"]) {
    assert.ok(schema.has(table), `table ${table}`);
  }
  assert.ok(schema.get("rooms")!.includes("played"));
  assert.ok(schema.get("tracks")!.includes("scoreboard_at"));
  assert.ok(schema.get("accounts")!.includes("library_base"));
  assert.ok(!schema.get("players")!.includes("unique"));
});
