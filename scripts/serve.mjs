// Lance le jeu sur le réseau local.
//   npm run dev     → next dev   (développement)
//   npm run partie  → next start (après next build, plus fluide)
// Écoute sur toutes les interfaces (0.0.0.0) et annonce le nom quiecoute.local (mDNS)
// pour que les autres PC n'aient pas à taper l'adresse IP.

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { createRequire } from "node:module";

try {
  process.loadEnvFile(".env.local");
} catch {
  // pas de .env.local : valeurs par défaut
}

const require = createRequire(import.meta.url);
const prod = process.argv.includes("--prod");
const port = Number(process.env.PORT) || 4747;
const NAME = "quiecoute.local";
const VIRTUAL = /vethernet|wsl|hyper-v|virtualbox|vmware|vbox|docker|loopback|bluetooth|default switch/i;

// Port déjà pris ? (le jeu tourne sans doute déjà dans un autre terminal)
const free = await new Promise((resolve) => {
  const probe = createServer()
    .once("error", () => resolve(false))
    .once("listening", () => probe.close(() => resolve(true)))
    .listen(port, "0.0.0.0");
});
if (!free) {
  console.error(`\n  Le port ${port} est déjà utilisé : le jeu tourne peut-être déjà dans un autre terminal.`);
  console.error(`  Ferme-le (Ctrl+C), ou choisis un autre port avec PORT=… dans .env.local.\n`);
  process.exit(1);
}

const ips = Object.entries(networkInterfaces())
  .filter(([name]) => !VIRTUAL.test(name))
  .flatMap(([name, addrs]) =>
    (addrs ?? []).filter((a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")).map((a) => ({ name, ip: a.address })),
  );

// --- Annonce mDNS : quiecoute.local → IP de ce PC ------------------------------
let mdnsOk = false;
if (process.env.MDNS !== "off" && ips.length) {
  try {
    const mdns = require("multicast-dns")({ reuseAddr: true });
    mdns.on("query", (query) => {
      const asked = query.questions.some((q) => q.name.toLowerCase() === NAME && (q.type === "A" || q.type === "ANY"));
      if (asked) mdns.respond({ answers: ips.map(({ ip }) => ({ name: NAME, type: "A", ttl: 120, data: ip })) });
    });
    mdns.on("error", () => {});
    mdnsOk = true;
  } catch {
    mdnsOk = false;
  }
}

const line = "─".repeat(60);
console.log(`\n${line}\n  Qui écoute ça ?  —  ${prod ? "mode partie" : "mode développement"}\n${line}`);
console.log(`  Sur ce PC      : http://localhost:${port}`);
if (mdnsOk) console.log(`  Sur le réseau  : http://${NAME}:${port}`);
for (const { name, ip } of ips) console.log(`                   http://${ip}:${port}   (${name})`);
if (!ips.length) console.log("  Aucune carte réseau trouvée : seul ce PC pourra jouer.");
console.log(`\n  Si les autres n'arrivent pas à se connecter : voir « Réseau » dans le README`);
console.log(`  (pare-feu Windows : npm run pare-feu, en administrateur).\n${line}\n`);

const nextBin = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, prod ? "start" : "dev", "-H", "0.0.0.0", "-p", String(port)], {
  stdio: "inherit",
  env: { ...process.env, PORT: String(port) },
});
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
