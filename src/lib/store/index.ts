import "server-only";
import { fileStore } from "./file-store";
import { supabaseStore } from "./supabase-store";
import type { Store } from "./types";

export function supabaseConfigured(): boolean {
  // Simulation (make simulation) : toujours les fichiers de .simulation/, jamais la vraie base.
  if (process.env.QE_SIMULATION) return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Supabase si les clés sont dans .env.local, sinon fichiers locaux (data/local-db). */
export function getStore(): Store {
  return supabaseConfigured() ? supabaseStore : fileStore;
}

export type * from "./types";
