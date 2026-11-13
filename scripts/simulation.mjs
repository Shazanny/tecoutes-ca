// Partie de test avec de fausses personnes : make simulation (ou npm run simulation).
//
// - Données à part, dans le dossier temporaire du système (jamais les vraies parties, profils ni
//   bibliothèques). Hors du projet : sinon next dev verrait chaque écriture comme un changement de
//   code et rechargerait la page en boucle.
// - Les fausses personnes ont des morceaux tirés au hasard dans les classements Deezer :
//   rien ne vient des bibliothèques des vrais joueurs, donc personne n'est spoilé.
// - Le serveur tourne sur un autre port (4848 par défaut) ; tu joues « Toi » dans le navigateur
//   et des bots prennent les autres personnes : ils rejoignent, se disent prêts, votent et mettent des pouces.
//
// Options (variables d'environnement) :
//   SIM_PORT=4848      port du serveur de test
//   SIM_BOTS=5         nombre maximum de bots (moins = places libres pour un 2e navigateur)
//   SIM_TITRES=30      morceaux par fausse personne
//   SIM_DIR=…          dossier des données de test (par défaut : dossier temporaire du système)

import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const DIR = process.env.SIM_DIR ? resolve(process.env.SIM_DIR) : join(tmpdir(), "qui-ecoute-simulation");
const PORT = Number(process.env.SIM_PORT) || 4848;
const MAX_BOTS = process.env.SIM_BOTS === undefined ? Infinity : Number(process.env.SIM_BOTS);
const PER_PERSON = Number(process.env.SIM_TITRES) || 30;
// Hors ligne : catalogue fictif et faux Deezer (src/lib/fake-deezer.ts), sans internet. Les extraits sont muets.
const OFFLINE = Boolean(process.env.SIM_HORS_LIGNE);
const OFFLINE_GENRES = { 0: "Alternative", 132: "Pop", 152: "Rock", 116: "Rap/Hip Hop", 106: "Electro", 165: "R&B" };
const BASE = `http://localhost:${PORT}`;

// Genres Deezer : chaque fausse personne a ses goûts, pour qu'on puisse deviner un peu.
// speed : délai de vote (ms après le début de l'extrait) ; skip : chance de ne pas voter ;
// fickle : chance de changer d'avis.
const PERSONS = [
  { id: "toi", name: "Toi", genre: 0, bot: false },
  { id: "alice", name: "Alice", genre: 132, label: "pop", speed: [1500, 6000], skip: 0.05, fickle: 0.1 },
  { id: "bastien", name: "Bastien", genre: 152, label: "rock", speed: [4000, 14000], skip: 0.1, fickle: 0.05 },
  { id: "chloe", name: "Chloé", genre: 116, label: "rap", speed: [800, 3500], skip: 0.02, fickle: 0.25 },
  { id: "dylan", name: "Dylan", genre: 106, label: "électro", speed: [6000, 20000], skip: 0.2, fickle: 0 },
  { id: "emma", name: "Emma", genre: 165, label: "R&B", speed: [2000, 9000], skip: 0.08, fickle: 0.15 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = ([a, b]) => a + Math.random() * (b - a);
const log = (who, msg) => console.log(`  \x1b[36m[${who}]\x1b[0m ${msg}`);

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// --- 1. Données de test ------------------------------------------------------

async function chart(genre) {
  const res = await fetch(`https://api.deezer.com/chart/${genre}/tracks?limit=100`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Deezer a répondu ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`Deezer : ${json.error.message ?? "erreur"}`);
  return (json.data ?? []).filter((t) => t.readable !== false && t.preview);
}

/** Morceaux du catalogue fictif, au format des classements Deezer. */
function offlineChart(genre) {
  const { tracks } = JSON.parse(readFileSync(join(ROOT, "data", "fixtures", "faux-catalogue.json"), "utf8"));
  return tracks.filter((t) => t.genre === OFFLINE_GENRES[genre]).map((t) => ({ id: t.id, title: t.title, artist: { name: t.artist } }));
}

async function prepareData() {
  console.log(OFFLINE ? "\n  Hors ligne : morceaux tirés du catalogue fictif (extraits muets)…" : "\n  Tirage des morceaux des fausses personnes sur Deezer…");
  const taken = new Set();
  const libraries = {};
  for (const p of PERSONS) {
    const tracks = shuffle(OFFLINE ? offlineChart(p.genre) : await chart(p.genre)).filter((t) => !taken.has(t.id)).slice(0, PER_PERSON);
    for (const t of tracks) taken.add(t.id);
    libraries[p.id] = tracks.map((t) => ({ title: t.title, artist: t.artist.name, deezerId: t.id }));
  }
  // Un morceau en commun entre Alice et Emma : pour tester les propriétaires multiples.
  if (libraries.alice.length && libraries.emma.length) libraries.emma.push(libraries.alice[0]);

  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(join(DIR, "generated"), { recursive: true });
  writeFileSync(join(DIR, "persons.json"), JSON.stringify(PERSONS.map((p) => ({ id: p.id, name: p.name, avatar: null })), null, 2));
  for (const [id, lib] of Object.entries(libraries)) writeFileSync(join(DIR, "generated", `${id}.json`), JSON.stringify(lib));
  for (const p of PERSONS) console.log(`    ${p.name.padEnd(8)} ${String(libraries[p.id].length).padStart(3)} morceaux${p.label ? ` (${p.label})` : ""}`);
}

// --- 2. Serveur de test ------------------------------------------------------

function startServer() {
  const child = spawn(process.execPath, [join(ROOT, "scripts/serve.mjs")], {
    cwd: ROOT,
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...process.env, PORT: String(PORT), QE_DATA_DIR: DIR, QE_SIMULATION: "1", MDNS: "off", ...(OFFLINE ? { QE_FAUX_DEEZER: "1" } : {}) },
  });
  child.on("exit", (code) => {
    console.log(`\n  Le serveur de test s'est arrêté${code ? ` (code ${code})` : ""}.`);
    process.exit(code ?? 0);
  });
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
}

async function waitForServer() {
  for (;;) {
    try {
      if ((await fetch(`${BASE}/api/rooms`)).ok) return;
    } catch {
      // pas encore prêt
    }
    await sleep(1000);
  }
}

// --- 3. Bots -------------------------------------------------------------------

async function api(path, { token, body } = {}) {
  const headers = { "content-type": "application/json" };
  if (token) headers["x-player-token"] = token;
  const res = await fetch(`${BASE}/api${path}`, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data: json };
}

/** Un bot = une fausse personne dans un salon. */
class Bot {
  constructor(person, code, token) {
    this.person = person;
    this.code = code;
    this.token = token;
    this.handled = new Set(); // manches déjà prises en charge
    this.gone = false;
    this.lastPhase = "";
    this.lastChange = Date.now();
  }

  /** Les bots interrogent le salon sans arrêt, ce qui le garderait ouvert pour toujours : ils partent
   *  2 min après la fin de la partie, ou si plus rien ne bouge depuis 5 min (salon abandonné). */
  idleTooLong(s) {
    const phase = `${s.status}:${s.round?.trackId ?? ""}:${s.round?.status ?? ""}:${s.players.length}`;
    if (phase !== this.lastPhase) {
      this.lastPhase = phase;
      this.lastChange = Date.now();
    }
    const idle = Date.now() - this.lastChange;
    return idle > (s.status === "finished" ? 2 : 5) * 60_000;
  }

  async loop() {
    while (!this.gone) {
      try {
        await this.step();
      } catch {
        // serveur en train de recompiler, réseau… on réessaie
      }
      await sleep(1000);
    }
  }

  async step() {
    const { ok, status, data: s } = await api(`/rooms/${this.code}/state`, { token: this.token });
    if (!ok) {
      if (status === 404 || status === 401 || status === 403) {
        log(this.person.name, `quitte le salon ${this.code}`);
        this.gone = true;
      }
      return;
    }
    if (!s.me) {
      log(this.person.name, `a été retiré du salon ${s.code}`);
      this.gone = true;
      return;
    }
    if (this.idleTooLong(s)) {
      log(this.person.name, `quitte le salon ${this.code} (plus rien ne bouge)`);
      this.gone = true;
      return;
    }
    const me = s.players.find((p) => p.id === s.me.playerId);
    if (s.status === "lobby" && me && !me.ready) {
      await api(`/rooms/${this.code}/ready`, { token: this.token, body: { ready: true } });
      log(this.person.name, "est prêt");
    }
    const round = s.round;
    if (s.status !== "playing" || !round || round.status !== "voting" || this.handled.has(round.trackId)) return;
    this.handled.add(round.trackId);
    if (round.myVote) return;

    const offset = s.serverNow - Date.now();
    const startsAt = (round.startsAt ?? s.serverNow) - offset;
    const endsAt = round.voteEndsAt ? round.voteEndsAt - offset : startsAt + 30000;
    const label = `manche ${round.index + 1}/${round.total}`;
    if (Math.random() < this.person.skip) {
      log(this.person.name, `${label} : ne vote pas`);
      return;
    }
    const delay = Math.min(between(this.person.speed), Math.max(0, endsAt - startsAt - 1500));
    void this.vote(round.trackId, s.candidates, startsAt + delay, label);
  }

  async vote(trackId, candidates, at, label) {
    // Chaque premier vote raccourcit le chrono : comme un vrai joueur, le bot se dépêche alors.
    while (Date.now() < at) {
      await sleep(Math.min(500, Math.max(0, at - Date.now())));
      const { ok, data: s } = await api(`/rooms/${this.code}/state`, { token: this.token });
      if (!ok || s.round?.trackId !== trackId || s.round.status !== "voting") return;
      if (s.round.voteEndsAt && s.round.voteEndsAt - s.serverNow < 1500) break;
    }
    const first = pick(candidates);
    const res = await api(`/rooms/${this.code}/vote`, { token: this.token, body: { trackId, personId: first } });
    if (!res.ok) return log(this.person.name, `${label} : vote refusé (${res.data.error ?? res.status})`);
    log(this.person.name, `${label} : vote ${first} en ${(res.data.ms / 1000).toFixed(1)} s`);
    // Un pouce une fois sur deux, plutôt en l'air : de quoi tester les titres « Meilleurs goûts » et « Goûts de chiotte ».
    if (Math.random() < 0.5) {
      const value = Math.random() < 0.6 ? 1 : -1;
      const rated = await api(`/rooms/${this.code}/rate`, { token: this.token, body: { trackId, value } });
      if (rated.ok) log(this.person.name, `${label} : pouce ${value > 0 ? "en l'air" : "vers le bas"}`);
    }
    if (candidates.length > 1 && Math.random() < this.person.fickle) {
      await sleep(between([1500, 5000]));
      const second = pick(candidates.filter((c) => c !== first));
      const again = await api(`/rooms/${this.code}/vote`, { token: this.token, body: { trackId, personId: second } });
      log(this.person.name, again.ok ? `${label} : change d'avis → ${second}` : `${label} : changement refusé (${again.data.error ?? again.status})`);
    }
  }
}

const bots = new Map(); // "CODE:personId" → Bot
/** Places déjà tenues par un bot : un bot peut les reprendre. Pas celle d'un humain absent, qui doit pouvoir revenir. */
const botPlaces = new Set();

/** Toutes les 2 s : les bots prennent les places libres des salons ouverts. */
async function fillRooms() {
  for (;;) {
    try {
      const { ok, data: rooms } = await api("/rooms");
      for (const room of ok ? rooms : []) {
        let resumable = null;
        for (const personId of room.freePersons) {
          const person = PERSONS.find((p) => p.id === personId && p.bot !== false);
          const key = `${room.code}:${personId}`;
          if (!person || bots.has(key)) continue;
          const active = [...bots.values()].filter((b) => !b.gone && b.code === room.code).length;
          if (active >= MAX_BOTS) continue;
          // Place d'un humain parti (onglet fermé, 2e navigateur) : on la lui laisse.
          if (!botPlaces.has(key)) {
            resumable ??= (await api(`/rooms/${room.code}/state`)).data.resumablePersons ?? [];
            if (resumable.includes(personId)) continue;
          }
          const res = await api(`/rooms/${room.code}/join`, { body: { personId, pseudo: `${person.name} (bot)` } });
          if (!res.ok) continue;
          botPlaces.add(key);
          const bot = new Bot(person, room.code, res.data.token);
          bots.set(key, bot);
          log(person.name, `rejoint le salon ${room.code}`);
          void bot.loop().then(() => bots.delete(key));
        }
      }
    } catch {
      // serveur pas prêt ou en train de recompiler
    }
    await sleep(2000);
  }
}

// --- C'est parti ----------------------------------------------------------------

// Une simulation tourne déjà ? On s'arrête avant de toucher à ses données (ses salons y sont).
const portFree = await new Promise((done) => {
  const probe = createServer()
    .once("error", () => done(false))
    .once("listening", () => probe.close(() => done(true)))
    .listen(PORT, "0.0.0.0");
});
if (!portFree) {
  console.error(`\n  Le port ${PORT} est déjà utilisé : une simulation tourne sans doute déjà dans un autre terminal.`);
  console.error(`  Ouvre http://localhost:${PORT}, ou arrête-la (Ctrl+C), ou choisis un autre port avec SIM_PORT=…\n`);
  process.exit(1);
}

try {
  await prepareData();
} catch (e) {
  console.error(`\n  Impossible de tirer les morceaux sur Deezer : ${e.message}`);
  console.error("  Il faut une connexion internet pour la simulation.\n");
  process.exit(1);
}
startServer();
await waitForServer();
const line = "─".repeat(60);
console.log(`\n${line}\n  SIMULATION prête : http://localhost:${PORT}`);
console.log("  1. Créer un salon, cocher les personnes, choisir « Toi ».");
console.log("  2. Les bots rejoignent tout seuls, se disent prêts et votent.");
console.log(`  Ctrl+C pour arrêter. Données de test : ${DIR} (recréé à chaque lancement)\n${line}\n`);
await fillRooms();
