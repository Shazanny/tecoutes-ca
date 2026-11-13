// Charge .env.local (et .env) pour les scripts lancés hors de Next, qui ne le fait que pour lui.
// Une variable déjà définie dans le terminal n'est pas remplacée.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function loadEnvLocal(root = process.cwd()) {
  for (const name of [".env.local", ".env"]) {
    const file = join(root, name);
    if (!existsSync(file)) continue;
    for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = raw.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || process.env[m[1]] !== undefined) continue;
      process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  }
}
