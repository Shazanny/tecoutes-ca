import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { getTrack, searchTracks, type DeezerTrack } from "./deezer";
import type { LibraryTrack } from "./import";
import { COVER_SIZES, coverKeys, coverStage, hasCover } from "./cover-blur";
import { tinyCover } from "./cover-fetch";
import { hasLyrics, lyricsExcerpt } from "./lyrics";
import { redact } from "./lyrics-excerpt";
import { getLibraries, getPersons, libraryKeys } from "./persons";
import { balancedOrder } from "./random";
import { NO_VOTE, OWNER_PENALTY, scoreTrack } from "./scoring";
import { getStore, supabaseConfigured } from "./store";
import type { PickRow, PlayerRow, PrepState, RoomRow, TrackRow, VoteRow } from "./store";
import { genreFor } from "./genres";
import { applyGame, type FinishedGame } from "./stats";
import { computeTitles } from "./titles";
import { cleanStyles, familiesFromTags, matchesFamilies, matchesStyles, stylesLabel, type StyleId } from "./styles";
import { artistKey, artistTags, cachedArtistTags } from "./artist-styles";
import { cacheKeyFor, genresFor, knownGenres, resolveWithCache, trackStylesFor } from "./track-info";
import { warmLibraries } from "./style-warmup";
import type { CacheRow } from "./store";
import { artistCore, trackKey } from "./text";
import { DEFAULT_SETTINGS, speedWindowMs, TIMING, VOTE_RULES, VOTE_SECONDS_CHOICES, type HistoryGame, type LyricsView, type OpenRoom, type PublicPerson, type RoomState, type Settings } from "./types";

export class GameError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const store = () => getStore();
const nowIso = () => new Date().toISOString();
/**
 * Un joueur est noté « présent » au plus une fois toutes les 3 s : assez souvent pour repérer
 * un absent en quelques secondes, sans écrire à chaque rafraîchissement.
 */
const SEEN_EVERY_MS = 3_000;
/**
 * Absent : son navigateur n'a plus demandé l'état du salon depuis 15 s (onglet fermé, PC en veille,
 * réseau coupé). S'il n'a pas voté, il ne bloque plus la manche, et sa place peut être reprise
 * depuis un autre appareil. Un joueur là mais qui n'a pas encore cliqué, lui, n'est pas absent.
 */
const ABSENT_AFTER_MS = 15_000;
/** Salon vide : personne n'y est revenu depuis 2 minutes (onglets fermés). Il est alors supprimé. */
const EMPTY_AFTER_MS = 2 * 60_000;

const lastSeen = (p: PlayerRow) => p.seen_at ?? Date.parse(p.joined_at);
const isAbsent = (p: PlayerRow, now = Date.now()) => now - lastSeen(p) > ABSENT_AFTER_MS;

/**
 * Plus personne sur le salon. La dernière activité du salon (création, votes, phases) compte aussi :
 * un salon tout juste créé, ou une partie lancée avant la mise à jour, n'est pas pris pour vide.
 */
function isEmptyRoom(room: RoomRow, players: PlayerRow[], now = Date.now()): boolean {
  const last = Math.max(Date.parse(room.updated_at), ...players.map(lastSeen));
  return now - last > EMPTY_AFTER_MS;
}

/** Annonce de la manche avant l'extrait (c'est aussi le temps que chaque PC charge le son). */
const START_DELAY_MS = TIMING.intro;

// ---------------------------------------------------------------------------
// Validation

function cleanSettings(input: Partial<Settings> | undefined, base: Settings = DEFAULT_SETTINGS): Settings {
  const n = Math.round(Number(input?.tracksPerPerson ?? base.tracksPerPerson));
  return {
    tracksPerPerson: Number.isFinite(n) ? Math.min(20, Math.max(1, n)) : base.tracksPerPerson,
    showVoteCount: typeof input?.showVoteCount === "boolean" ? input.showVoteCount : base.showVoteCount,
    titles: typeof input?.titles === "boolean" ? input.titles : base.titles,
    audioMode: input?.audioMode === "host" || input?.audioMode === "all" ? input.audioMode : base.audioMode,
    voteSeconds: (VOTE_SECONDS_CHOICES as readonly number[]).includes(Number(input?.voteSeconds))
      ? Number(input?.voteSeconds)
      : base.voteSeconds,
    autoAdvance: typeof input?.autoAdvance === "boolean" ? input.autoAdvance : base.autoAdvance,
    mode: input?.mode === "lyrics" || input?.mode === "audio" || input?.mode === "cover" ? input.mode : base.mode,
    styles: input?.styles !== undefined ? cleanStyles(input.styles) : base.styles,
  };
}

/** Réglages d'un salon, complétés si le salon a été créé avec une version précédente. */
const settingsOf = (room: RoomRow) => cleanSettings(room.settings);

/** Ouvre une manche : annonce, puis extrait et vote (avec ou sans limite de temps). */
function openRound(room: RoomRow) {
  const startsAt = Date.now() + START_DELAY_MS;
  const seconds = settingsOf(room).voteSeconds;
  return { status: "voting" as const, starts_at: startsAt, vote_ends_at: seconds > 0 ? startsAt + seconds * 1000 : null };
}

function cleanPseudo(pseudo: unknown, personId: string, persons: PublicPerson[]): string {
  const fallback = persons.find((p) => p.id === personId)?.name ?? "Joueur";
  const s = typeof pseudo === "string" ? pseudo.replace(/\s+/g, " ").trim().slice(0, 24) : "";
  return s || fallback;
}

function cleanPersonList(list: unknown, persons: PublicPerson[]): string[] {
  const known = new Set(persons.map((p) => p.id));
  const ids = Array.isArray(list) ? list.filter((x): x is string => typeof x === "string" && known.has(x)) : [];
  return [...new Set(ids)];
}

const newToken = () => randomBytes(24).toString("base64url");

function newCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (const b of randomBytes(4)) code += letters[b % letters.length];
  return code;
}

// ---------------------------------------------------------------------------
// Accès

async function loadRoom(code: string): Promise<RoomRow> {
  const room = await store().getRoom(String(code).toUpperCase());
  if (!room) throw new GameError(404, "Ce salon n'existe pas (ou plus).");
  return room;
}

async function auth(room: RoomRow, token: string | null): Promise<PlayerRow> {
  const player = token ? await store().getPlayerByToken(room.id, token) : null;
  if (!player) throw new GameError(401, "Tu ne fais pas partie de ce salon.");
  return player;
}

function requireHost(room: RoomRow, player: PlayerRow) {
  if (room.host_player_id !== player.id) throw new GameError(403, "Seul l'hôte peut faire ça.");
}

function requireStatus(room: RoomRow, ...statuses: RoomRow["status"][]) {
  if (!statuses.includes(room.status)) throw new GameError(409, "Action impossible à ce moment de la partie.");
}

// ---------------------------------------------------------------------------
// Salons

export async function createRoom(body: {
  presentPersons?: unknown;
  settings?: Partial<Settings>;
  pseudo?: unknown;
  personId?: unknown;
}) {
  const persons = await getPersons();
  const present = cleanPersonList(body.presentPersons, persons);
  if (present.length < 2) throw new GameError(400, "Choisis au moins deux personnes présentes.");
  const personId = String(body.personId ?? "");
  if (!present.includes(personId)) throw new GameError(400, "Choisis qui tu es parmi les personnes présentes.");

  const s = store();
  await s.deleteOldRooms(new Date(Date.now() - 24 * 3600_000).toISOString());

  let code = newCode();
  for (let i = 0; i < 20 && (await s.getRoom(code)); i++) code = newCode();

  const roomId = randomUUID();
  const player: PlayerRow = {
    id: randomUUID(),
    room_id: roomId,
    token: newToken(),
    pseudo: cleanPseudo(body.pseudo, personId, persons),
    person_id: personId,
    ready: false,
    joined_at: nowIso(),
    seen_at: Date.now(),
  };
  await s.createRoom({
    id: roomId,
    code,
    host_player_id: player.id,
    status: "lobby",
    present_persons: present,
    settings: cleanSettings(body.settings),
    prep: null,
    notes: [],
    played: [],
    current_index: 0,
    created_at: nowIso(),
    updated_at: nowIso(),
  });
  await s.insertPlayer(player);
  return { code, token: player.token };
}

/**
 * Salons ouverts : en attente, ou déjà lancés (on peut les rejoindre si on fait partie des
 * personnes présentes). Au passage, les salons vides sont supprimés :
 * l'accueil interroge cette liste toutes les quelques secondes, pas besoin de minuterie.
 */
export async function listOpenRooms(): Promise<OpenRoom[]> {
  const s = store();
  const now = Date.now();
  const rooms = await s.listRecentRooms(new Date(now - 24 * 3600_000).toISOString());
  const out: OpenRoom[] = [];
  for (const room of rooms.sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const players = await s.listPlayers(room.id);
    if (isEmptyRoom(room, players, now)) {
      await s.deleteRoom(room.id, room.code);
      continue;
    }
    if (room.status === "finished") continue;
    let round: OpenRoom["round"] = null;
    if (room.status === "playing") {
      const total = (await s.listTracks(room.id)).filter((t) => t.position !== null).length;
      round = { index: room.current_index, total };
    }
    out.push({
      code: room.code,
      hostPseudo: players.find((p) => p.id === room.host_player_id)?.pseudo ?? "?",
      persons: room.present_persons,
      playerCount: players.length,
      status: room.status,
      round,
      // Une personne dont le joueur est absent est libre aussi : on peut reprendre sa place.
      freePersons: room.present_persons.filter((id) => !players.some((p) => p.person_id === id && !isAbsent(p, now))),
    });
  }
  return out;
}

export async function joinRoom(code: string, body: { pseudo?: unknown; personId?: unknown }) {
  const room = await loadRoom(code);
  if (room.status === "finished") throw new GameError(409, "Cette partie est terminée.");
  const personId = String(body.personId ?? "");
  if (!room.present_persons.includes(personId)) throw new GameError(400, "Cette personne n'est pas dans ce salon.");
  const persons = await getPersons();
  const player: PlayerRow = {
    id: randomUUID(),
    room_id: room.id,
    token: newToken(),
    pseudo: cleanPseudo(body.pseudo, personId, persons),
    person_id: personId,
    ready: false,
    joined_at: nowIso(),
    seen_at: Date.now(),
  };
  if (!(await store().insertPlayer(player))) {
    // Personne déjà prise : si son joueur est absent (onglet fermé, autre appareil…), on reprend
    // sa place avec ses points. Son ancien navigateur n'y a plus accès.
    const resumed = await store().resumePlayer(room.id, personId, Date.now() - ABSENT_AFTER_MS, {
      token: player.token,
      pseudo: player.pseudo,
      seen_at: Date.now(),
    });
    const name = persons.find((p) => p.id === personId)?.name ?? personId;
    if (!resumed) throw new GameError(409, `${name} est déjà pris par un autre joueur.`);
  }
  await store().updateRoom(room.id, {});
  return { token: player.token };
}

export async function kickPlayer(code: string, token: string | null, playerId: string) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  if (playerId !== me.id) requireHost(room, me);
  if (playerId === room.host_player_id) throw new GameError(400, "L'hôte ne peut pas quitter son propre salon.");
  await store().deletePlayer(playerId);
  await store().updateRoom(room.id, {});
  if (room.status === "playing") await maybeAutoReveal(room);
}

/** L'hôte ferme le salon pour tout le monde. */
export async function closeRoom(code: string, token: string | null) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireHost(room, me);
  await store().deleteRoom(room.id, room.code);
}

export async function updateLobby(
  code: string,
  token: string | null,
  body: { settings?: Partial<Settings>; presentPersons?: unknown },
) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireHost(room, me);
  const patch: Partial<RoomRow> = {};
  if (body.settings) {
    requireStatus(room, "lobby");
    patch.settings = cleanSettings(body.settings, settingsOf(room));
  }
  if (body.presentPersons !== undefined) {
    // Personnes présentes : modifiables avant et pendant la partie (pas pendant le tirage).
    // Pendant la partie, une personne ajoutée peut rejoindre et voter ; ses morceaux n'y sont pas.
    if (room.status === "preparing") throw new GameError(409, "Attends la fin du tirage des morceaux.");
    requireStatus(room, "lobby", "playing");
    const present = cleanPersonList(body.presentPersons, await getPersons());
    const players = await store().listPlayers(room.id);
    const missing = players.find((p) => !present.includes(p.person_id));
    if (missing) throw new GameError(400, `${missing.pseudo} est déjà dans le salon : impossible de retirer sa personne.`);
    if (present.length < 2) throw new GameError(400, "Il faut au moins deux personnes présentes.");
    patch.present_persons = present;
  }
  await store().updateRoom(room.id, patch);
}

export async function setReady(code: string, token: string | null, ready: boolean) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  await store().updatePlayer(me.id, { ready: Boolean(ready) });
  await store().updateRoom(room.id, {});
}

// ---------------------------------------------------------------------------
// Mode de secours : choisir ses morceaux à la main dans le catalogue Deezer

export async function searchCatalog(q: string) {
  const query = q.trim().slice(0, 100);
  if (query.length < 2) return [];
  const results = await searchTracks(query, 20);
  return results.map((t) => ({ deezerId: t.id, title: t.title, artist: t.artist, cover: t.cover }));
}

export async function addPick(code: string, token: string | null, deezerId: number) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireStatus(room, "lobby");
  const picks = (await store().listPicks(room.id)).filter((p) => p.person_id === me.person_id);
  if (picks.length >= 30) throw new GameError(400, "30 morceaux maximum.");
  const t = await getTrack(Number(deezerId));
  if (!t) throw new GameError(400, "Ce morceau n'a pas d'extrait sur Deezer, choisis-en un autre.");
  await store().insertPick({
    id: randomUUID(),
    room_id: room.id,
    person_id: me.person_id,
    deezer_id: t.id,
    title: t.title,
    artist: t.artist,
    album: t.album,
    cover: t.cover,
    created_at: nowIso(),
  });
  await store().updateRoom(room.id, {});
}

export async function removePick(code: string, token: string | null, pickId: string) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireStatus(room, "lobby");
  await store().deletePick(room.id, pickId, me.person_id);
  await store().updateRoom(room.id, {});
}

// ---------------------------------------------------------------------------
// Tirage des morceaux

/** Personnes qui peuvent fournir des morceaux : bibliothèque importée ou morceaux choisis à la main. */
function contributors(room: RoomRow, picks: PickRow[], persons: PublicPerson[]): string[] {
  const libs = new Set(persons.filter((p) => p.libraryCount > 0).map((p) => p.id));
  const withPicks = new Set(picks.map((p) => p.person_id));
  return room.present_persons.filter((p) => libs.has(p) || withPicks.has(p));
}

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function startGame(code: string, token: string | null) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireHost(room, me);
  requireStatus(room, "lobby");
  const picks = await store().listPicks(room.id);
  if (contributors(room, picks, await getPersons()).length === 0) {
    throw new GameError(400, "Personne n'a de morceaux : importe des bibliothèques ou ajoute des morceaux à la main.");
  }
  await store().resetGame(room.id);
  const prep: PrepState = {
    target: settingsOf(room).tracksPerPerson,
    seed: randomUUID(),
    cursor: {},
    relaxed: [],
    exhausted: [],
    picksImported: false,
  };
  const ok = await store().transitionRoom(room.id, "lobby", { status: "preparing", prep, notes: [], current_index: 0 });
  if (!ok) throw new GameError(409, "La partie est déjà lancée.");
}

/**
 * Partie filtrée par style : au-delà de ce nombre de morceaux d'un autre style tirés chez quelqu'un,
 * on arrête de chercher chez lui (une bibliothèque sans rap ne ferait pas appeler Deezer 3 000 fois).
 */
const MAX_STYLE_MISSES = 150;

/** Toutes les personnes présentes qui possèdent ce morceau (bibliothèque ou choix manuels). */
function findOwners(
  room: RoomRow,
  picks: PickRow[],
  keysByPerson: Map<string, Set<string>>,
  keys: string[],
  deezerId: number,
  isrc?: string,
): string[] {
  const owners = new Set<string>();
  for (const p of room.present_persons) {
    const lib = keysByPerson.get(p) ?? new Set<string>();
    if (keys.some((k) => lib.has(k)) || lib.has(`dz:${deezerId}`) || (isrc && lib.has(`isrc:${isrc}`))) owners.add(p);
  }
  for (const pick of picks) {
    if (pick.deezer_id === deezerId || keys.includes(trackKey(pick.title, pick.artist))) owners.add(pick.person_id);
  }
  return [...owners];
}

/**
 * Une étape de préparation (quelques secondes max, pour rester compatible avec
 * des fonctions serverless). Le navigateur de l'hôte rappelle tant que ce n'est pas fini.
 * Si un morceau est introuvable ou sans extrait, on en tire un autre chez la même personne.
 */
export async function prepareStep(code: string, token: string | null): Promise<{ done: boolean }> {
  let room = await loadRoom(code);
  const me = await auth(room, token);
  requireHost(room, me);
  if (room.status !== "preparing") return { done: room.status !== "lobby" };
  const s = store();
  const prep = room.prep!;
  const target = prep.target;
  const deadline = Date.now() + 6000;

  const picks = (await s.listPicks(room.id)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const tracks = await s.listTracks(room.id);
  const usedKeys = new Set(tracks.map((t) => t.dedupe_key));
  const usedIds = new Set(tracks.map((t) => t.deezer_id));
  const found: Record<string, number> = {};
  for (const t of tracks) found[t.drawn_for] = (found[t.drawn_for] ?? 0) + 1;
  const persons = await getPersons();
  const people = contributors(room, picks, persons);
  // Bibliothèques chargées une fois par étape (exports d'origine + imports faits dans le jeu).
  const libraries = await getLibraries(room.present_persons);
  // Artistes que chacun a exclus de ses parties (page Bibliothèque) : jamais tirés chez lui. Ils
  // restent dans sa bibliothèque, il reste propriétaire de leurs titres tirés chez les autres.
  const accounts = await Promise.all(room.present_persons.map((id) => s.getAccount(id)));
  const drawLibs = new Map(
    room.present_persons.map((id, i) => {
      const off = new Set((accounts[i]?.excluded_artists ?? []).map(artistCore));
      const lib = libraries.get(id) ?? [];
      return [id, off.size ? lib.filter((t) => !off.has(artistCore(t.artist))) : lib] as const;
    }),
  );
  const keysByPerson = new Map([...libraries].map(([id, lib]) => [id, libraryKeys(lib)]));
  // Morceaux déjà joués dans les parties précédentes de ce salon : on les évite.
  const played = new Set(room.played ?? []);
  const relaxed = (prep.relaxed ??= []);
  const alreadyPlayed = (key: string, deezerId: number) => played.has(key) || played.has(`dz:${deezerId}`);

  // Mode difficile : un morceau sans paroles (instrumental, OST, trop rare pour LRCLIB) n'entre pas
  // dans la partie ; on en tire un autre chez la même personne, comme pour un morceau introuvable.
  // Si LRCLIB ne répond pas, on ne peut pas savoir : on arrête de vérifier pour cette partie et on
  // garde les morceaux (l'extrait passera pendant le vote), plutôt que de tout écarter.
  const lyricsOnly = settingsOf(room).mode === "lyrics";
  // Mode pochette : un album sans pochette n'a rien à montrer, on en tire un autre. Deux morceaux du
  // même album non plus : une fois la pochette reconnue, la seconde serait donnée.
  const coverOnly = settingsOf(room).mode === "cover";
  const usedCovers = new Set(coverOnly ? tracks.flatMap(coverKeys) : []);
  // Partie filtrée par style : le style vient de l'album sur Deezer, gardé dans le cache.
  const styles = settingsOf(room).styles;
  const styleMisses = (prep.styleMisses ??= {});
  const pickLabel = (dz: DeezerTrack, personId: string) => `${dz.title} (${persons.find((p) => p.id === personId)?.name ?? personId})`;
  const insert = async (personId: string, dz: DeezerTrack, key: string, isrc?: string, fromPick = false) => {
    if (usedIds.has(dz.id) || usedKeys.has(key)) return;
    usedIds.add(dz.id);
    usedKeys.add(key);
    if (lyricsOnly && !prep.lyricsDown) {
      const ok = await hasLyrics({ deezer_id: dz.id, title: dz.title, artist: dz.artist });
      if (ok === null) prep.lyricsDown = true;
      else if (!ok) {
        if (fromPick) (prep.noLyricsPicks ??= []).push(pickLabel(dz, personId));
        return;
      }
    }
    if (coverOnly) {
      if (!hasCover(dz.cover)) return;
      const covers = coverKeys(dz);
      if (covers.some((c) => usedCovers.has(c))) {
        if (fromPick) (prep.sameCoverPicks ??= []).push(pickLabel(dz, personId));
        return;
      }
      for (const c of covers) usedCovers.add(c);
    }
    const owners = new Set(findOwners(room, picks, keysByPerson, [key, trackKey(dz.title, dz.artist)], dz.id, isrc ?? dz.isrc));
    owners.add(personId);
    const row: TrackRow = {
      id: randomUUID(),
      room_id: room.id,
      drawn_for: personId,
      owners: [...owners],
      dedupe_key: key,
      deezer_id: dz.id,
      title: dz.title,
      artist: dz.artist,
      album: dz.album,
      cover: dz.cover,
      position: null,
      status: "pending",
      starts_at: null,
      vote_ends_at: null,
      revealed_at: null,
      scoreboard_at: null,
      created_at: nowIso(),
    };
    if (await s.insertTrack(row)) found[personId] = (found[personId] ?? 0) + 1;
  };

  // 1. Morceaux choisis à la main.
  if (!prep.picksImported) {
    // Les morceaux pas encore joués d'abord, dans un ordre différent à chaque partie.
    const fresh = shuffle(picks.filter((p) => !alreadyPlayed(trackKey(p.title, p.artist), p.deezer_id)));
    const replays = shuffle(picks.filter((p) => alreadyPlayed(trackKey(p.title, p.artist), p.deezer_id)));
    for (const pick of [...fresh, ...replays]) {
      if ((found[pick.person_id] ?? 0) >= target) continue;
      if (styles.length > 0) {
        const families = await trackStylesFor({ title: pick.title, artist: pick.artist, deezerId: pick.deezer_id });
        if (!matchesFamilies(families, styles)) {
          (prep.offStylePicks ??= []).push(`${pick.title} (${persons.find((p) => p.id === pick.person_id)?.name ?? pick.person_id})`);
          continue;
        }
      }
      await insert(
        pick.person_id,
        { id: pick.deezer_id, title: pick.title, artist: pick.artist, album: pick.album, cover: pick.cover, preview: "" },
        trackKey(pick.title, pick.artist),
        undefined,
        true,
      );
    }
    prep.picksImported = true;
  }

  // 2. Tirage dans les bibliothèques, une personne après l'autre.
  const withLibrary = people.filter((p) => (drawLibs.get(p)?.length ?? 0) > 0);
  /** Morceau d'un autre style qu'il a fallu chercher sur Deezer : compte pour la limite. */
  const offStyle = (personId: string) => {
    styleMisses[personId] = (styleMisses[personId] ?? 0) + 1;
    if (styleMisses[personId] >= MAX_STYLE_MISSES && !prep.exhausted.includes(personId)) prep.exhausted.push(personId);
  };
  // Graine propre à cette partie : « Rejouer » donne un nouveau tirage. Ordre aléatoire mais
  // reproductible (chaque étape de préparation retrouve le même tirage), équilibré par artiste.
  const orders = new Map<string, number[]>();
  const orderFor = (personId: string, lib: LibraryTrack[]) => {
    let order = orders.get(personId);
    if (!order) {
      order = balancedOrder(
        lib.map((t) => artistCore(t.artist)),
        `${prep.seed ?? room.id}:${personId}`,
      );
      orders.set(personId, order);
    }
    return order;
  };
  // Partie filtrée par style. Le style d'un artiste vient de MusicBrainz (voir artist-styles.ts) :
  // un artiste connu hors style est écarté sans aucun appel. Pour un artiste que MusicBrainz ne
  // connaît pas, on se rabat sur le style des albums Deezer, avec une déduction par artiste (« 2
  // titres connus, aucun dans le style »). Le cache est lu une fois par étape, pour tout le salon.
  let cacheRows: Map<string, CacheRow> | null = null;
  /** Familles MusicBrainz de chaque artiste (artistCore) ; [] : MusicBrainz ne sait pas. */
  const artistFamilies = new Map<string, StyleId[]>();
  const artistFit = new Map<string, { fit: number; off: number }>();
  const noteArtist = (artist: string, genres: readonly string[]) => {
    const a = artistFit.get(artist) ?? { fit: 0, off: 0 };
    if (matchesStyles(genres, styles)) a.fit++;
    else a.off++;
    artistFit.set(artist, a);
  };
  const styleKnowledge = async () => {
    if (!cacheRows) {
      const all = [...libraries.values()].flat();
      cacheRows = await s.cacheGet([...new Set([...all.map(cacheKeyFor), ...all.map((t) => artistKey(t.artist))])]);
      for (const [core, tags] of await cachedArtistTags(
        all.map((t) => t.artist),
        cacheRows,
      ))
        artistFamilies.set(core, familiesFromTags(tags));
      const seen = new Set<string>();
      for (const t of all) {
        const k = trackKey(t.title, t.artist);
        if (seen.has(k)) continue; // même titre chez deux personnes : compté une fois
        seen.add(k);
        const g = knownGenres(t, cacheRows);
        if (g) noteArtist(artistCore(t.artist), g);
      }
    }
    return cacheRows;
  };
  /** Au moins 2 titres connus de cet artiste, aucun dans le style : on ne cherche pas les autres. */
  const artistOffStyle = (artist: string) => {
    const a = artistFit.get(artist);
    return Boolean(a && a.fit === 0 && a.off >= 2);
  };

  const tryNext = async (personId: string) => {
    const lib = drawLibs.get(personId) ?? [];
    const order = orderFor(personId, lib);
    const allowReplays = relaxed.includes(personId);
    let cursor = prep.cursor[personId] ?? 0;
    while (cursor < lib.length) {
      const cand = lib[order[cursor++]];
      prep.cursor[personId] = cursor;
      const key = trackKey(cand.title, cand.artist);
      if (usedKeys.has(key)) continue;
      if (!allowReplays && (played.has(key) || (cand.deezerId && played.has(`dz:${cand.deezerId}`)))) continue;
      const artist = artistCore(cand.artist);
      let byArtist = false; // le style vient de l'artiste (MusicBrainz) : pas besoin de l'album
      if (styles.length > 0) {
        const rows = await styleKnowledge();
        let families = artistFamilies.get(artist);
        if (families === undefined) {
          // Artiste jamais cherché : une requête MusicBrainz (une seconde), valable pour tous ses titres.
          const tags = await artistTags(cand.artist);
          families = familiesFromTags(tags);
          if (tags !== null) artistFamilies.set(artist, families);
          if (families.length > 0 && !matchesFamilies(families, styles)) return offStyle(personId);
        }
        if (families.length > 0) {
          if (!matchesFamilies(families, styles)) continue; // connu hors style : titre suivant, sans appel
          byArtist = true;
        } else {
          // MusicBrainz ne connaît pas l'artiste : style de l'album, connu ou déduit des autres titres.
          const known = knownGenres(cand, rows);
          if (known ? !matchesStyles(known, styles) : artistOffStyle(artist)) continue;
        }
      }
      const dz = await resolveWithCache(cand);
      if (!dz || (!allowReplays && alreadyPlayed(key, dz.id))) return;
      if (styles.length > 0 && !byArtist) {
        const genres = await genresFor(cand, dz);
        if (genres) noteArtist(artist, genres);
        if (!matchesStyles(genres, styles)) return offStyle(personId);
      }
      await insert(personId, dz, key, cand.isrc);
      return;
    }
    if (!allowReplays && played.size > 0) {
      // Plus assez de morceaux inédits : 2e passage en acceptant ceux déjà joués.
      relaxed.push(personId);
      prep.cursor[personId] = 0;
      return;
    }
    prep.cursor[personId] = cursor;
    if (!prep.exhausted.includes(personId)) prep.exhausted.push(personId);
  };

  for (;;) {
    const needing = withLibrary.filter((p) => (found[p] ?? 0) < target && !prep.exhausted.includes(p));
    if (needing.length === 0) break;
    await Promise.all(needing.map(tryNext));
    await s.updateRoom(room.id, { prep });
    if (Date.now() > deadline) return { done: false };
  }
  await s.updateRoom(room.id, { prep });

  // 3. Finalisation : même nombre de morceaux pour chacun, puis on les mélange.
  room = await loadRoom(code);
  const all = (await s.listTracks(room.id)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const byPerson = new Map<string, TrackRow[]>();
  for (const t of all) byPerson.set(t.drawn_for, [...(byPerson.get(t.drawn_for) ?? []), t]);
  const nameOf = (id: string) => persons.find((p) => p.id === id)?.name ?? id;
  const notes: string[] = [];
  const empty = people.filter((p) => !byPerson.get(p)?.length);
  if (empty.length) {
    const what =
      styles.length > 0
        ? `aucun morceau ${stylesLabel(styles)} trouvé`
        : lyricsOnly && !prep.lyricsDown
          ? "aucun morceau avec paroles"
          : "aucun morceau trouvable sur Deezer";
    notes.push(`${empty.map(nameOf).join(", ")} : ${what}, ${empty.length > 1 ? "ils jouent" : "joue"} seulement pour deviner.`);
  }
  if (prep.noLyricsPicks?.length) {
    notes.push(`Sans paroles, ${prep.noLyricsPicks.length > 1 ? "écartés" : "écarté"} du mode difficile : ${prep.noLyricsPicks.join(", ")}.`);
  }
  if (prep.offStylePicks?.length) {
    notes.push(`Pas du style de la partie, ${prep.offStylePicks.length > 1 ? "écartés" : "écarté"} : ${prep.offStylePicks.join(", ")}.`);
  }
  if (prep.lyricsDown) {
    notes.push("Les paroles (LRCLIB) ne répondent pas : certains morceaux passeront avec le son pendant le vote.");
  }
  if (prep.sameCoverPicks?.length) {
    notes.push(`Même pochette qu'un autre morceau de la partie, ${prep.sameCoverPicks.length > 1 ? "écartés" : "écarté"} : ${prep.sameCoverPicks.join(", ")}.`);
  }
  if (byPerson.size === 0) {
    const why =
      styles.length > 0
        ? `Aucun morceau ${stylesLabel(styles)} trouvé chez les personnes présentes : ajoute un style ou joue sans filtre.`
        : lyricsOnly && !prep.lyricsDown
          ? "Aucun morceau avec paroles trouvé : essaie en mode classique."
          : "Aucun morceau trouvé sur Deezer.";
    await s.transitionRoom(room.id, "preparing", { status: "lobby", prep: null, notes: [why] });
    return { done: true };
  }
  // Chacun a jusqu'à `target` morceaux. Quelqu'un qui en a moins joue avec ceux qu'il a,
  // sans réduire les autres ; sans aucun morceau, il joue seulement pour deviner.
  const keep = new Map<string, TrackRow[]>();
  const drop: string[] = [];
  const short: string[] = [];
  for (const [p, list] of byPerson) {
    const n = Math.min(target, list.length);
    if (n < target) short.push(`${nameOf(p)} (${n})`);
    keep.set(p, shuffle(list.slice(0, n)));
    drop.push(...list.slice(n).map((t) => t.id));
  }
  if (short.length) {
    notes.push(`Moins de ${target} morceaux pour ${short.join(", ")} : on prend ceux qui existent, les autres en ont ${target}.`);
  }
  await s.deleteTracks(drop);

  // Ordre de passage : les morceaux de chacun sont étalés sur toute la partie (quelqu'un qui en a
  // moins n'est pas regroupé au début ou à la fin), jamais deux fois de suite la même personne
  // quand c'est possible. Avec le même nombre pour tous, ça revient à un tour de chaque personne.
  const remaining = new Map([...keep].map(([p, list]) => [p, [...list]]));
  const taken = new Map<string, number>();
  const due = (p: string) => ((taken.get(p) ?? 0) + 0.5) / keep.get(p)!.length;
  const total = [...keep.values()].reduce((n, l) => n + l.length, 0);
  const order: TrackRow[] = [];
  while (order.length < total) {
    const last = order.at(-1)?.drawn_for;
    const left = [...remaining.keys()].filter((p) => remaining.get(p)!.length > 0);
    const pool = left.length > 1 ? left.filter((p) => p !== last) : left;
    // Tri stable après mélange : à égalité, l'ordre reste aléatoire.
    const next = shuffle(pool).sort((a, b) => due(a) - due(b))[0];
    order.push(remaining.get(next)!.shift()!);
    taken.set(next, (taken.get(next) ?? 0) + 1);
  }
  for (let i = 0; i < order.length; i++) {
    await s.updateTrack(order[i].id, { position: i, ...(i === 0 ? openRound(room) : {}) });
  }
  await s.transitionRoom(room.id, "preparing", { status: "playing", current_index: 0, notes, prep });
  return { done: true };
}

// ---------------------------------------------------------------------------
// Partie

async function currentTrack(room: RoomRow): Promise<{ track: TrackRow | null; positioned: TrackRow[] }> {
  const positioned = (await store().listTracks(room.id))
    .filter((t) => t.position !== null)
    .sort((a, b) => a.position! - b.position!);
  return { track: positioned[room.current_index] ?? null, positioned };
}

// Déroulé d'une manche (comme un quiz) :
//   voting (annonce « Manche N » puis extrait + vote) → revealed (réponse, répartition des votes)
//   → scoreboard (classement intermédiaire) → manche suivante.
// La dernière manche passe directement de revealed au podium final.
// Les transitions sont conditionnelles : si deux PC les déclenchent en même temps, une seule passe.

/** Temps de réponse : du début de l'extrait au dernier choix du joueur. */
function answerMs(v: VoteRow, track: TrackRow): number {
  const at = v.voted_at ?? Date.parse(v.created_at);
  return Math.max(0, at - (track.starts_at ?? at));
}

function scoreVotes(room: RoomRow, votes: VoteRow[], track: TrackRow, players: PlayerRow[]) {
  const personOf = new Map(players.map((p) => [p.id, p.person_id]));
  const withMs = votes.map((v) => ({
    id: v.id,
    voted_person: v.voted_person,
    voter_person: personOf.get(v.player_id) ?? "",
    ms: answerMs(v, track),
  }));
  return scoreTrack(withMs, track.owners, speedWindowMs(settingsOf(room)));
}

async function reveal(room: RoomRow, track: TrackRow) {
  const s = store();
  const won = await s.transitionTrack(track.id, "voting", { status: "revealed", revealed_at: Date.now() });
  if (!won) return;
  const [votes, players] = await Promise.all([s.listVotes(room.id), s.listPlayers(room.id)]);
  const trackVotes = votes.filter((v) => v.track_id === track.id);
  await s.setVotePoints(scoreVotes(room, trackVotes, track, players).map(({ id, points }) => ({ id, points })));
  // Propriétaire qui n'a pas voté du tout : malus aussi, sauf s'il est arrivé pendant la manche
  // ou s'il est absent (il n'a pas pu entendre le morceau).
  const now = Date.now();
  for (const p of players) {
    const owner = track.owners.includes(p.person_id);
    const wasThere = track.starts_at === null || Date.parse(p.joined_at) <= track.starts_at;
    if (!owner || !wasThere || isAbsent(p, now) || trackVotes.some((v) => v.player_id === p.id)) continue;
    await s.upsertVote({
      id: randomUUID(),
      room_id: room.id,
      track_id: track.id,
      player_id: p.id,
      voted_person: NO_VOTE,
      points: -OWNER_PENALTY,
      voted_at: null,
      created_at: nowIso(),
    });
  }
  // On prévient d'abord les navigateurs : la révélation n'attend pas Deezer.
  await s.updateRoom(room.id, {});
  // Style du morceau (statistiques d'écoute, affiché sous l'artiste) : il arrive juste après,
  // avec un deuxième signal pour l'afficher.
  const genre = await genreFor(track.deezer_id, track.artist);
  if (genre) {
    await s.updateTrack(track.id, { genre });
    await s.updateRoom(room.id, {});
  }
}

/** Fait avancer la manche d'une phase. */
async function advance(room: RoomRow, track: TrackRow, positioned: TrackRow[]) {
  const s = store();
  if (track.status === "voting") return reveal(room, track);
  const isLast = room.current_index + 1 >= positioned.length;
  if (track.status === "revealed" && !isLast) {
    if (await s.transitionTrack(track.id, "revealed", { status: "scoreboard", scoreboard_at: Date.now() })) {
      await s.updateRoom(room.id, {});
    }
    return;
  }
  if (isLast) {
    // Une seule transition passe : les statistiques ne sont comptées qu'une fois par partie.
    if (await s.transitionRoom(room.id, "playing", { status: "finished" })) await recordStats(room);
    return;
  }
  const next = positioned[room.current_index + 1];
  if (await s.transitionTrack(next.id, "pending", openRound(room))) {
    await s.updateRoom(room.id, { current_index: room.current_index + 1 });
  }
}

/** Heure de fin de la phase en cours quand l'enchaînement est automatique. */
function phaseEndsAt(room: RoomRow, track: TrackRow): number | null {
  if (track.status === "voting") return track.vote_ends_at;
  if (!settingsOf(room).autoAdvance) return null;
  if (track.status === "revealed" && track.revealed_at) return track.revealed_at + TIMING.reveal;
  if (track.status === "scoreboard" && track.scoreboard_at) return track.scoreboard_at + TIMING.scoreboard;
  return null;
}

/**
 * Transitions automatiques (fin du temps de vote, enchaînement des phases).
 * Pas de minuterie côté serveur : c'est vérifié à chaque requête des navigateurs,
 * qui rafraîchissent pile à l'heure de fin de chaque phase.
 */
async function tick(room: RoomRow): Promise<boolean> {
  if (room.status !== "playing") return false;
  const { track, positioned } = await currentTrack(room);
  if (!track) return false;
  const end = phaseEndsAt(room, track);
  if (end === null || Date.now() < end + 250) {
    // Un joueur vient de passer absent : les votes des autres suffisent peut-être déjà.
    return track.status === "voting" && maybeAutoReveal(room, track);
  }
  await advance(room, track, positioned);
  return true;
}

/**
 * Quand tous les joueurs présents ont voté, les résultats tombent. Un absent qui n'a pas voté ne
 * bloque pas la manche ; quelqu'un qui est là mais n'a pas encore cliqué, si. S'il n'y a plus
 * personne de présent, on ne révèle rien : la partie attend que quelqu'un revienne.
 */
async function maybeAutoReveal(room: RoomRow, current?: TrackRow): Promise<boolean> {
  const track = current ?? (await currentTrack(room)).track;
  if (!track || track.status !== "voting") return false;
  const now = Date.now();
  if (track.starts_at !== null && now < track.starts_at) return false;
  const [players, votes] = await Promise.all([store().listPlayers(room.id), store().listVotes(room.id)]);
  const voted = new Set(votes.filter((v) => v.track_id === track.id).map((v) => v.player_id));
  const someoneHere = players.some((p) => !isAbsent(p, now));
  if (!someoneHere || !players.every((p) => voted.has(p.id) || isAbsent(p, now))) return false;
  await reveal(room, track);
  return true;
}

export async function vote(code: string, token: string | null, body: { trackId?: unknown; personId?: unknown }) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireStatus(room, "playing");
  const { track, positioned } = await currentTrack(room);
  if (!track || track.id !== body.trackId) throw new GameError(409, "Ce morceau est déjà passé.");
  if (track.status !== "voting") throw new GameError(409, "Les votes sont fermés pour ce morceau.");
  const now = Date.now();
  if (track.vote_ends_at && now > track.vote_ends_at + 500) throw new GameError(409, "Trop tard, le temps est écoulé !");
  if (track.starts_at && now < track.starts_at - 1000) throw new GameError(409, "Attends le début de l'extrait.");
  const personId = String(body.personId ?? "");
  const candidates = new Set(positioned.map((t) => t.drawn_for));
  if (!candidates.has(personId)) throw new GameError(400, "Vote invalide.");
  // Même choix qu'avant : on ne touche à rien, pour ne pas relancer le chrono.
  const previous = (await store().listVotes(room.id)).find((v) => v.track_id === track.id && v.player_id === me.id);
  if (previous?.voted_person === personId) return { ms: answerMs(previous, track) };
  if (previous && track.vote_ends_at && now > track.vote_ends_at - VOTE_RULES.lockLast) {
    throw new GameError(409, "Vote verrouillé : dans les 5 dernières secondes, on ne change plus d'avis.");
  }
  const row: VoteRow = {
    id: randomUUID(),
    room_id: room.id,
    track_id: track.id,
    player_id: me.id,
    voted_person: personId,
    points: null,
    voted_at: now,
    created_at: nowIso(),
  };
  await store().upsertVote(row);
  if (!previous) await cutVoteTime(room, track.id);
  await store().updateRoom(room.id, {});
  await maybeAutoReveal(room);
  return { ms: answerMs(row, track) };
}

/**
 * Pouce sur le morceau en cours : 1 (j'aime), -1 (j'aime pas) ou 0 (retirer). Possible pendant le vote
 * et la révélation. Chacun ne voit que le sien jusqu'à la révélation : rien n'aide à deviner.
 */
export async function rate(code: string, token: string | null, body: { trackId?: unknown; value?: unknown }) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireStatus(room, "playing");
  const { track } = await currentTrack(room);
  if (!track || track.id !== body.trackId) throw new GameError(409, "Ce morceau est déjà passé.");
  if (track.starts_at && Date.now() < track.starts_at - 1000) throw new GameError(409, "Attends le début de l'extrait.");
  const value = Number(body.value);
  if (value === 0) await store().deleteRating(track.id, me.id);
  else if (value === 1 || value === -1) {
    await store().setRating({ id: randomUUID(), room_id: room.id, track_id: track.id, player_id: me.id, value, created_at: nowIso() });
  } else throw new GameError(400, "Pouce invalide.");
  await store().updateRoom(room.id, {});
}

type RatingLike = { track_id: string; player_id: string; value: 1 | -1 };

/** La partie vue par les titres et les statistiques : morceaux révélés, votes notés, pouces. */
function finishedGame(players: PlayerRow[], tracks: TrackRow[], votes: VoteRow[], ratings: RatingLike[]): FinishedGame {
  const revealed = tracks.filter((t) => t.position !== null && (t.status === "revealed" || t.status === "scoreboard"));
  const byId = new Map(revealed.map((t) => [t.id, t]));
  return {
    players: players.map((p) => ({ id: p.id, personId: p.person_id })),
    tracks: revealed.map((t) => ({ id: t.id, owners: t.owners, genre: t.genre ?? null })),
    votes: votes
      .filter((v) => byId.has(v.track_id) && v.points !== null)
      .map((v) => ({ trackId: v.track_id, playerId: v.player_id, votedPerson: v.voted_person, ms: answerMs(v, byId.get(v.track_id)!), points: v.points ?? 0 })),
    ratings: ratings.filter((r) => byId.has(r.track_id)).map((r) => ({ trackId: r.track_id, playerId: r.player_id, value: r.value })),
  };
}

/** La partie telle que la garde l'historique : joueurs classés, morceaux dans l'ordre, qui a trouvé quoi. */
function historyOf(room: RoomRow, players: PlayerRow[], tracks: TrackRow[], votes: VoteRow[]): HistoryGame {
  const revealed = tracks
    .filter((t) => t.position !== null && (t.status === "revealed" || t.status === "scoreboard"))
    .sort((a, b) => a.position! - b.position!);
  const byId = new Map(revealed.map((t) => [t.id, t]));
  const personOf = new Map(players.map((p) => [p.id, p.person_id]));
  const counted = votes.filter((v) => byId.has(v.track_id) && v.points !== null);
  const right = (v: VoteRow) => byId.get(v.track_id)!.owners.includes(v.voted_person);
  const settings = settingsOf(room);
  return {
    id: randomUUID(),
    code: room.code,
    finishedAt: nowIso(),
    mode: settings.mode,
    styles: settings.styles,
    players: players
      .map((p) => {
        const mine = counted.filter((v) => v.player_id === p.id);
        return { personId: p.person_id, pseudo: p.pseudo, points: mine.reduce((n, v) => n + (v.points ?? 0), 0), correct: mine.filter(right).length };
      })
      .sort((a, b) => b.points - a.points),
    tracks: revealed.map((t) => ({
      title: t.title,
      artist: t.artist,
      album: t.album,
      cover: t.cover,
      drawnFor: t.drawn_for,
      owners: t.owners,
      genre: t.genre ?? null,
      foundBy: [...new Set(counted.filter((v) => v.track_id === t.id && right(v)).map((v) => personOf.get(v.player_id)!).filter(Boolean))],
    })),
  };
}

/**
 * Salon avec un filtre de style : le navigateur de l'hôte appelle ceci en boucle tant qu'il est dans
 * le salon, pour chercher à l'avance le style des artistes des personnes présentes (gardé dans le
 * cache). Le tirage, ensuite, écarte sans appeler Deezer. Rien n'est gardé en mémoire entre deux appels.
 */
export async function warmStyles(code: string, token: string | null) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireHost(room, me);
  // Pas de condition sur le réglage : l'hôte peut cocher un style juste avant que le salon soit à jour.
  if (room.status !== "lobby") return { done: true, covered: 0, artists: 0 };
  return warmLibraries(room.present_persons);
}

/** Les dernières parties de mon profil, pour l'onglet « Historique ». */
export async function myHistory(personId: string): Promise<HistoryGame[]> {
  return (await store().listGames(personId, 50)).map((g) => g.game);
}

/** Fin de partie : ajoute la partie aux statistiques de chaque joueur et à l'historique (une seule fois, voir advance). */
async function recordStats(room: RoomRow) {
  try {
    const s = store();
    const [players, tracks, votes, ratings] = await Promise.all([s.listPlayers(room.id), s.listTracks(room.id), s.listVotes(room.id), s.listRatings(room.id)]);
    try {
      const history = historyOf(room, players, tracks, votes);
      if (history.tracks.length > 0) {
        await s.saveGame({ id: history.id, finished_at: history.finishedAt, persons: [...new Set(players.map((p) => p.person_id))], game: history });
      }
    } catch (e) {
      console.error("Partie non ajoutée à l'historique :", e);
    }
    const game = finishedGame(players, tracks, votes, ratings);
    if (game.tracks.length === 0 || game.players.length === 0) return;
    const previous = await s.getPersonStats(game.players.map((p) => p.personId));
    // Titres désactivés dans les réglages du salon : aucun n'est décerné, donc aucun n'est compté.
    const titles = settingsOf(room).titles ? computeTitles(game, settingsOf(room).mode) : [];
    await s.savePersonStats(applyGame(previous, game, titles, nowIso()));
  } catch (e) {
    // Les statistiques ne doivent jamais bloquer la fin d'une partie.
    console.error("Statistiques non enregistrées :", e);
  }
}

/** Premier vote d'un joueur : le chrono perd 10 s, sans descendre sous 5 s pour les autres. */
async function cutVoteTime(room: RoomRow, trackId: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { track } = await currentTrack(room);
    if (!track || track.id !== trackId || track.status !== "voting" || !track.vote_ends_at) return;
    const floor = Date.now() + VOTE_RULES.minLeftAfterCut;
    const next = Math.min(track.vote_ends_at, Math.max(floor, track.vote_ends_at - VOTE_RULES.cutPerVote));
    if (next === track.vote_ends_at) return;
    if (await store().shrinkVoteEnd(track.id, track.vote_ends_at, next)) return;
  }
}

export async function forceReveal(code: string, token: string | null) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireHost(room, me);
  requireStatus(room, "playing");
  const { track } = await currentTrack(room);
  if (track) await reveal(room, track);
}

/** Bouton de l'hôte : passe à la phase suivante (révéler → classement → manche suivante). */
export async function nextTrack(code: string, token: string | null) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireHost(room, me);
  requireStatus(room, "playing");
  const { track, positioned } = await currentTrack(room);
  if (track) await advance(room, track, positioned);
}

export async function restart(code: string, token: string | null) {
  const room = await loadRoom(code);
  const me = await auth(room, token);
  requireHost(room, me);
  requireStatus(room, "finished", "playing", "preparing");
  // On retient les morceaux réellement entendus pour ne pas les retirer à la partie suivante.
  const heard = (await store().listTracks(room.id)).filter((t) => t.position !== null && t.status !== "pending");
  const played = [
    ...new Set([...(room.played ?? []), ...heard.flatMap((t) => [t.dedupe_key, trackKey(t.title, t.artist), `dz:${t.deezer_id}`])]),
  ].slice(-6000);
  await store().resetGame(room.id);
  for (const p of await store().listPlayers(room.id)) await store().updatePlayer(p.id, { ready: false });
  await store().updateRoom(room.id, { status: "lobby", prep: null, notes: [], played, current_index: 0 });
}

/**
 * Lien d'extrait tout frais, demandé juste avant de jouer (les liens Deezer expirent).
 * Mode difficile : pendant le vote, pas de son si on a trouvé des paroles (`later` : il viendra à la
 * révélation, qui le redemande). Sans paroles, l'extrait passe normalement.
 */
export async function previewFor(code: string, token: string | null) {
  const room = await loadRoom(code);
  await auth(room, token);
  requireStatus(room, "playing");
  const { track } = await currentTrack(room);
  if (!track) throw new GameError(404, "Pas de morceau en cours.");
  if (settingsOf(room).mode === "lyrics") {
    if (track.status === "voting" || track.status === "pending") {
      if (await lyricsExcerpt(track)) return { trackId: track.id, url: null, startsAt: null, later: true };
    } else {
      const fresh = await getTrack(track.deezer_id);
      // Sans paroles, l'extrait passe depuis le début du vote : il continue, il ne repart pas de zéro.
      if (!(await lyricsExcerpt(track))) return { trackId: track.id, url: fresh?.preview ?? null, startsAt: track.starts_at, later: false };
      // Avec paroles, le son part au moment de la révélation, en même temps sur tous les PC.
      return { trackId: track.id, url: fresh?.preview ?? null, startsAt: track.revealed_at ?? Date.now(), later: false };
    }
  }
  if (settingsOf(room).mode === "cover") {
    // Mode pochette : pas de son pendant le vote, il part à la révélation sur tous les PC.
    if (track.status === "voting" || track.status === "pending") return { trackId: track.id, url: null, startsAt: null, later: true };
    const fresh = await getTrack(track.deezer_id);
    return { trackId: track.id, url: fresh?.preview ?? null, startsAt: track.revealed_at ?? Date.now(), later: false };
  }
  const fresh = await getTrack(track.deezer_id);
  return { trackId: track.id, url: fresh?.preview ?? null, startsAt: track.starts_at, later: false };
}

/**
 * Mode pochette : la vignette floue du morceau en cours. Le serveur choisit la netteté d'après
 * l'heure (impossible de demander la version nette en avance) et n'envoie jamais l'adresse de la
 * vraie pochette, qui n'arrive qu'à la révélation, avec le reste du morceau.
 */
export async function blurredCoverFor(code: string, token: string | null) {
  const room = await loadRoom(code);
  await auth(room, token);
  requireStatus(room, "playing");
  if (settingsOf(room).mode !== "cover") throw new GameError(409, "Cette partie ne se joue pas avec les pochettes.");
  const { track } = await currentTrack(room);
  if (!track) throw new GameError(404, "Pas de morceau en cours.");
  const revealed = track.status === "revealed" || track.status === "scoreboard";
  const stage = revealed ? 2 : coverStage(Date.now(), track.starts_at, track.vote_ends_at);
  return { trackId: track.id, stage, ...(await tinyCover(track.cover, COVER_SIZES[stage])) };
}

/**
 * Mode difficile : quelques lignes de paroles du morceau en cours, titre et artiste cachés.
 * Les mots cachés ne sont envoyés qu'à la révélation. `lines` null : pas de paroles trouvées.
 */
export async function lyricsFor(code: string, token: string | null): Promise<LyricsView> {
  const room = await loadRoom(code);
  await auth(room, token);
  requireStatus(room, "playing");
  if (settingsOf(room).mode !== "lyrics") throw new GameError(409, "Cette partie se joue avec le son, pas avec les paroles.");
  const { track } = await currentTrack(room);
  if (!track) throw new GameError(404, "Pas de morceau en cours.");
  const lines = await lyricsExcerpt(track);
  const revealed = track.status === "revealed" || track.status === "scoreboard";
  return { trackId: track.id, lines: lines && (revealed ? lines : redact(lines)), revealed };
}

// ---------------------------------------------------------------------------
// État envoyé aux navigateurs. Le propriétaire d'un morceau n'y figure
// qu'une fois le morceau révélé.

export async function getState(code: string, token: string | null): Promise<RoomState> {
  let room = await loadRoom(code);
  const s = store();
  // Présence notée avant d'avancer : celui qui demande l'état est là, même s'il revient d'un
  // onglet en veille. Sinon il pourrait être compté absent juste au moment où il revient.
  const caller = token ? await s.getPlayerByToken(room.id, token) : null;
  if (caller && Date.now() - lastSeen(caller) > SEEN_EVERY_MS) await s.touchPlayer(caller.id, Date.now());
  // Une phase est terminée (temps de vote écoulé, tout le monde a voté, enchaînement automatique) : on avance.
  if (await tick(room)) room = await loadRoom(code);
  const settings = settingsOf(room);
  const [players, picks, votes, ratings] = await Promise.all([s.listPlayers(room.id), s.listPicks(room.id), s.listVotes(room.id), s.listRatings(room.id)]);
  const me = token ? (players.find((p) => p.token === token) ?? null) : null;
  const now = Date.now();
  const absentIds = new Set(players.filter((p) => p.id !== me?.id && isAbsent(p, now)).map((p) => p.id));
  const persons = await getPersons();
  const presentPersons = room.present_persons
    .map((id) => persons.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const pickCounts: Record<string, number> = {};
  for (const p of picks) pickCounts[p.person_id] = (pickCounts[p.person_id] ?? 0) + 1;

  let candidates = contributors(room, picks, persons);
  let round: RoomState["round"] = null;
  let recap: RoomState["recap"] = null;
  let titles: RoomState["titles"] = null;
  let prepView: RoomState["prep"] = null;

  if (room.status === "preparing" && room.prep) {
    const tracks = await s.listTracks(room.id);
    const found: Record<string, number> = {};
    for (const t of tracks) found[t.drawn_for] = (found[t.drawn_for] ?? 0) + 1;
    prepView = { target: room.prep.target, found, exhausted: room.prep.exhausted };
  }

  let positionedTracks: TrackRow[] = [];
  if (room.status === "playing" || room.status === "finished") {
    const { track, positioned } = await currentTrack(room);
    positionedTracks = positioned;
    candidates = room.present_persons.filter((p) => positioned.some((t) => t.drawn_for === p));
    if (track && room.status === "playing" && me) {
      const trackVotes = votes.filter((v) => v.track_id === track.id);
      const revealed = track.status === "revealed" || track.status === "scoreboard";
      const myRow = trackVotes.find((v) => v.player_id === me.id);
      const detail = revealed ? new Map(scoreVotes(room, trackVotes, track, players).map((d) => [d.id, d])) : null;
      round = {
        index: room.current_index,
        total: positioned.length,
        trackId: track.id,
        status: track.status,
        startsAt: track.starts_at,
        voteEndsAt: track.vote_ends_at,
        phaseEndsAt: phaseEndsAt(room, track),
        isLast: room.current_index + 1 >= positioned.length,
        myVote: myRow?.voted_person ?? null,
        myVoteMs: myRow ? answerMs(myRow, track) : null,
        myRating: ratings.find((r) => r.track_id === track.id && r.player_id === me.id)?.value ?? null,
        votedPlayerIds: settings.showVoteCount || revealed ? trackVotes.filter((v) => v.voted_person !== NO_VOTE).map((v) => v.player_id) : undefined,
        reveal: revealed
          ? {
              title: track.title,
              artist: track.artist,
              album: track.album,
              cover: track.cover,
              owners: track.owners,
              genre: track.genre ?? null,
              ratings: ratings.filter((r) => r.track_id === track.id).map((r) => ({ playerId: r.player_id, value: r.value })),
              votes: trackVotes.map((v) => ({
                playerId: v.player_id,
                personId: v.voted_person,
                points: v.points ?? 0,
                difficulty: detail?.get(v.id)?.difficulty ?? 0,
                speed: detail?.get(v.id)?.speed ?? 0,
                penalty: detail?.get(v.id)?.penalty ?? 0,
                ms: answerMs(v, track),
              })),
            }
          : undefined,
      };
    }
    if (room.status === "finished") {
      recap = candidates.map((personId) => ({
        personId,
        tracks: positioned
          .filter((t) => t.owners.includes(personId))
          .map((t) => ({
            title: t.title,
            artist: t.artist,
            cover: t.cover,
            foundBy: votes.filter((v) => v.track_id === t.id && t.owners.includes(v.voted_person)).map((v) => v.player_id),
            likes: ratings.filter((r) => r.track_id === t.id && r.value > 0).length,
            dislikes: ratings.filter((r) => r.track_id === t.id && r.value < 0).length,
            genre: t.genre ?? null,
          })),
      }));
      titles = settings.titles ? computeTitles(finishedGame(players, positioned, votes, ratings), settings.mode) : null;
    }
  }

  // Seuls les votes déjà notés (morceaux révélés) comptent dans le classement.
  const revealedTracks = positionedTracks.filter((t) => t.status === "revealed" || t.status === "scoreboard");
  const currentId = round?.trackId;
  const scores = players.map((p) => {
    const mine = votes.filter((v) => v.player_id === p.id && v.points !== null);
    // Série : bonnes réponses d'affilée, en partant de la dernière manche révélée.
    let streak = 0;
    for (let i = revealedTracks.length - 1; i >= 0; i--) {
      const v = mine.find((x) => x.track_id === revealedTracks[i].id);
      if (!v || (v.points ?? 0) <= 0) break;
      streak++;
    }
    return {
      playerId: p.id,
      points: mine.reduce((n, v) => n + (v.points ?? 0), 0),
      correct: mine.filter((v) => (v.points ?? 0) > 0).length,
      streak,
      roundPoints: mine.find((v) => v.track_id === currentId)?.points ?? 0,
    };
  });

  return {
    serverNow: Date.now(),
    version: Date.parse(room.updated_at),
    realtime: supabaseConfigured(),
    code: room.code,
    status: room.status,
    settings,
    presentPersons,
    players: players
      .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      .map((p) => ({
        id: p.id,
        pseudo: p.pseudo,
        personId: p.person_id,
        isHost: p.id === room.host_player_id,
        ready: p.ready,
        absent: absentIds.has(p.id),
      })),
    takenPersons: players.filter((p) => !absentIds.has(p.id)).map((p) => p.person_id),
    resumablePersons: players.filter((p) => absentIds.has(p.id)).map((p) => p.person_id),
    me: me ? { playerId: me.id, personId: me.person_id, pseudo: me.pseudo, isHost: me.id === room.host_player_id } : null,
    myPicks: me
      ? picks.filter((p) => p.person_id === me.person_id).map((p) => ({ id: p.id, title: p.title, artist: p.artist, cover: p.cover }))
      : [],
    pickCounts,
    candidates,
    notes: room.notes,
    prep: prepView,
    round,
    scores,
    recap,
    titles,
  };
}
