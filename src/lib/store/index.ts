import "server-only";
import { fileStore } from "./file-store";
import { localSqliteStore } from "./sqlite-store";
import { supabaseStore } from "./supabase-store";
import type { Store } from "./types";

export function supabaseConfigured(): boolean {
  // Simulation (make simulation) : toujours des fichiers à part, jamais la vraie base.
  if (process.env.QE_SIMULATION) return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

let warned = false;

/**
 * Supabase si les clés sont dans .env.local. Sinon, la base SQLite locale (data/accounts/qui-ecoute.sqlite),
 * ou les anciens fichiers JSON (data/local-db, data/accounts) avec QE_STORE=fichiers, ou si
 * node:sqlite n'est pas disponible (Node trop ancien).
 */
export function getStore(): Store {
  if (supabaseConfigured()) return supabaseStore;
  if (process.env.QE_STORE === "fichiers") return fileStore;
  try {
    return localSqliteStore();
  } catch (e) {
    if (!warned) {
      warned = true;
      console.warn(`Stockage SQLite indisponible (${(e as Error).message}) : fichiers JSON à la place.`);
    }
    return fileStore;
  }
}

export type * from "./types";
