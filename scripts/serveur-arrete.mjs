// Avant une mise à jour (make maj, mettre-a-jour.cmd) : vérifie que le jeu ne tourne plus.
// Sinon npm ci viderait node_modules et npm run build réécrirait .next sous ses pieds ; sous Windows,
// un fichier verrouillé peut faire planter npm ci en plein milieu et laisser node_modules à moitié vide.
//   node scripts/serveur-arrete.mjs     → code 0 si le jeu et la simulation sont arrêtés, 1 sinon

import { readFileSync } from "node:fs";
import { createServer } from "node:net";

/** PORT de .env.local s'il y en a un (le jeu le lit aussi), sinon 4747. */
function gamePort() {
  if (process.env.PORT) return Number(process.env.PORT);
  try {
    const m = readFileSync(".env.local", "utf8").match(/^\s*PORT\s*=\s*["']?(\d+)/m);
    if (m) return Number(m[1]);
  } catch {}
  return 4747;
}

/** Le port est-il libre ? (même test que scripts/serve.mjs) */
const free = (port) =>
  new Promise((resolve) => {
    const probe = createServer()
      .once("error", () => resolve(false))
      .once("listening", () => probe.close(() => resolve(true)))
      .listen(port, "0.0.0.0");
  });

const ports = [
  [gamePort(), "le jeu"],
  [Number(process.env.SIM_PORT) || 4848, "la simulation"],
];
const busy = [];
for (const [port, what] of ports) if (!(await free(port))) busy.push(`${what} (port ${port})`);

if (busy.length) {
  console.error(`\n  ${busy.join(" et ")} tourne encore.`);
  console.error("  Ferme sa fenêtre (ou Ctrl+C dans son terminal), puis relance la mise à jour.\n");
  process.exit(1);
}
