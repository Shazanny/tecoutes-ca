import "server-only";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { GameError } from "./game";
import { importFile, mergeTracks } from "./import";
import { avatarUrl, builtinLibrary, builtinPersons, computeLibraryCount, libraryKeys, withoutExcluded } from "./persons";
import { getStore, type AccountRow, type LibraryFileRow } from "./store";
import { fold, trackKey } from "./text";
import { KEEP, waitAfterAttempt, waitText, WINDOW_MS } from "./login-throttle";
import type { AccountView, ImportResult } from "./types";

// Profils : prénom + mot de passe (pas d'e-mail), photo et bibliothèques importées en CSV.
// Les profils d'origine (data/persons.json) peuvent être « réclamés » en choisissant un mot de passe.
// Sessions sans état côté serveur : le jeton est `id.secret`, seul le SHA-256 du secret est stocké.

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const store = () => getStore();
const nowIso = () => new Date().toISOString();

const MAX_SESSIONS = 10;
export const MAX_CSV_BYTES = 4 * 1024 * 1024;
export const MAX_AVATAR_BYTES = 512 * 1024;
const MAX_FILES = 20;

// ---------------------------------------------------------------------------
// Mots de passe et sessions

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 32);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

async function openSession(account: AccountRow): Promise<string> {
  const secret = randomBytes(24).toString("base64url");
  const session_hashes = [...account.session_hashes, sha256(secret)].slice(-MAX_SESSIONS);
  await store().updateAccount(account.id, { session_hashes });
  return `${account.id}.${secret}`;
}

function parseToken(token: string | null): { id: string; secret: string } | null {
  const m = token?.match(/^([a-z0-9-]{1,40})\.([A-Za-z0-9_-]{20,})$/);
  return m ? { id: m[1], secret: m[2] } : null;
}

/** Profil connecté (en-tête x-account-token), sinon erreur 401. */
export async function authAccount(token: string | null): Promise<AccountRow> {
  const t = parseToken(token);
  const account = t ? await store().getAccount(t.id) : null;
  if (!t || !account || !account.session_hashes.includes(sha256(t.secret))) {
    throw new GameError(401, "Connecte-toi à ton profil.");
  }
  return account;
}

// ---------------------------------------------------------------------------
// Création, connexion

function cleanName(name: unknown): string {
  const s = typeof name === "string" ? name.replace(/\s+/g, " ").trim() : "";
  if (s.length < 2 || s.length > 24) throw new GameError(400, "Ton prénom doit faire entre 2 et 24 caractères.");
  return s;
}

/** Mot de passe pour se connecter : les anciens profils peuvent avoir un mot de passe de 4 caractères. */
function cleanPassword(password: unknown): string {
  const s = typeof password === "string" ? password : "";
  if (s.length < 4) throw new GameError(400, "Le mot de passe doit faire au moins 4 caractères.");
  if (s.length > 100) throw new GameError(400, "Le mot de passe est trop long.");
  return s;
}

/** Nouveau mot de passe (création, première connexion d'un profil d'origine) : 6 caractères minimum. */
const NEW_PASSWORD_MIN = 6;

function cleanNewPassword(password: unknown): string {
  const s = cleanPassword(password);
  if (s.length < NEW_PASSWORD_MIN) throw new GameError(400, `Choisis un mot de passe d'au moins ${NEW_PASSWORD_MIN} caractères.`);
  return s;
}

/** « Jean-Éric » → « jean-eric » : sert d'identifiant de personne dans les salons. */
function slugOf(name: string): string {
  return fold(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export async function createAccount(body: { name?: unknown; password?: unknown }) {
  const name = cleanName(body.name);
  const password = cleanNewPassword(body.password);
  const id = slugOf(name);
  if (!id) throw new GameError(400, "Ce prénom ne contient aucune lettre.");
  const taken = builtinPersons().find((p) => p.id === id);
  if (taken) {
    throw new GameError(409, `${taken.name} existe déjà. Si c'est toi, choisis « J'ai déjà un profil ».`);
  }
  const now = nowIso();
  const row: AccountRow = {
    id,
    name,
    password_hash: await hashPassword(password),
    session_hashes: [],
    avatar_type: null,
    avatar_version: null,
    library_count: null,
    created_at: now,
    updated_at: now,
  };
  if (!(await store().insertAccount(row))) {
    throw new GameError(409, `Un profil « ${name} » existe déjà. Si c'est toi, choisis « J'ai déjà un profil ».`);
  }
  return { id, token: await openSession(row) };
}

/**
 * Connexion. Pour un profil d'origine sans mot de passe, la première connexion
 * choisit le mot de passe (le profil est alors « réclamé »).
 */
export async function login(body: { id?: unknown; password?: unknown }) {
  const id = String(body.id ?? "");
  const password = cleanPassword(body.password);
  const account = await store().getAccount(id);
  if (account) {
    // L'essai est compté tout de suite, en une seule opération du stockage, avant le scrypt : des
    // essais envoyés en même temps ne peuvent pas s'écraser et passer à travers la limite.
    const now = Date.now();
    const attempts = await store().recordLoginAttempt(id, now, now - WINDOW_MS, KEEP);
    const wait = waitAfterAttempt(attempts, now);
    if (wait > 0) throw new GameError(429, `Trop d'essais de mot de passe pour ce profil : réessaie ${waitText(wait)}.`);
    if (!(await checkPassword(password, account.password_hash))) throw new GameError(401, "Mot de passe incorrect.");
    // Bon mot de passe : on repart de zéro. Session ouverte sur le profil relu (la liste des sessions
    // a pu changer pendant le scrypt).
    await store().updateAccount(id, { failed_logins: [] });
    const fresh = (await store().getAccount(id)) ?? account;
    return { id, token: await openSession(fresh), claimed: false };
  }
  const builtin = builtinPersons().find((p) => p.id === id);
  if (!builtin) throw new GameError(404, "Ce profil n'existe pas.");
  // Profil d'origine pas encore réclamé : ce mot de passe devient le sien.
  cleanNewPassword(password);
  const now = nowIso();
  const row: AccountRow = {
    id,
    name: builtin.name,
    password_hash: await hashPassword(password),
    session_hashes: [],
    avatar_type: null,
    avatar_version: null,
    library_count: null,
    created_at: now,
    updated_at: now,
  };
  // Deux réclamations en même temps : une seule gagne, l'autre doit se connecter normalement.
  if (!(await store().insertAccount(row))) throw new GameError(409, "Ce profil vient d'être protégé : connecte-toi avec son mot de passe.");
  return { id, token: await openSession(row), claimed: true };
}

export async function logout(token: string | null) {
  const account = await authAccount(token);
  const secret = parseToken(token)!.secret;
  await store().updateAccount(account.id, { session_hashes: account.session_hashes.filter((h) => h !== sha256(secret)) });
}

export async function renameAccount(token: string | null, body: { name?: unknown }) {
  const account = await authAccount(token);
  if (builtinPersons().some((p) => p.id === account.id)) throw new GameError(400, "Ce prénom vient de la liste d'origine : il ne se change pas ici.");
  await store().updateAccount(account.id, { name: cleanName(body.name) });
}

export async function deleteAccount(token: string | null) {
  const account = await authAccount(token);
  if (builtinPersons().some((p) => p.id === account.id)) {
    throw new GameError(400, "Un profil d'origine ne se supprime pas. Tu peux retirer tes fichiers importés et ta photo.");
  }
  await store().deleteAccount(account.id);
}

// ---------------------------------------------------------------------------
// Mon profil

export async function myAccount(token: string | null): Promise<AccountView> {
  const account = await authAccount(token);
  const builtin = builtinPersons().find((p) => p.id === account.id);
  const files = (await store().listLibraryFiles(account.id)).sort((a, b) => a.uploaded_at.localeCompare(b.uploaded_at));
  const base = withoutExcluded(builtinLibrary(account.id), account.excluded);

  // Même fusion que pour le jeu : le premier fichier qui contient un titre le « possède ».
  const seen = new Set<string>();
  const tracks: AccountView["tracks"] = [];
  const add = (list: { title: string; artist: string }[], source: string | null) => {
    for (const t of list) {
      const key = trackKey(t.title, t.artist);
      if (seen.has(key)) continue;
      seen.add(key);
      tracks.push({ title: t.title, artist: t.artist, source });
    }
  };
  add(base, null);
  for (const f of files) add(f.tracks, f.id);

  return {
    id: account.id,
    name: builtin?.name ?? account.name,
    avatar: avatarUrl(account, builtin?.avatar ?? null),
    hasPhoto: Boolean(account.avatar_type),
    color: account.color ?? null,
    tagline: account.tagline ?? null,
    builtin: Boolean(builtin),
    builtinCount: base.length,
    files: files.map((f) => ({
      id: f.id,
      filename: f.filename,
      uploadedAt: f.uploaded_at,
      rows: f.report.rows,
      kept: f.report.kept,
      skipped: f.report.skipped,
    })),
    tracks,
    excluded: account.excluded?.length ?? 0,
    excludedArtists: account.excluded_artists ?? [],
  };
}

/** Nombre de titres après fusion, gardé sur le profil pour ne pas tout relire à chaque affichage. */
async function refreshCount(accountId: string) {
  await store().updateAccount(accountId, await computeLibraryCount(accountId));
}

// ---------------------------------------------------------------------------
// Import de CSV

/** « likes.csv » déjà pris → « likes (2).csv ». */
function uniqueName(name: string, taken: string[]): string {
  const lower = new Set(taken.map((t) => t.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf(".");
  const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  for (let i = 2; ; i++) if (!lower.has(`${base} (${i})${ext}`.toLowerCase())) return `${base} (${i})${ext}`;
}

/**
 * Le CSV est converti tout de suite (même lecture que `npm run normalize`) et seuls les titres
 * sont gardés : le jeu ne lit jamais de CSV.
 * - Sans `replaceId` : les fichiers s'ajoutent à la bibliothèque (rien n'est remplacé, même nom compris).
 * - Avec `replaceId` : un seul fichier, qui prend la place de celui-là (bouton « Remplacer »).
 */
export async function importLibraryFiles(token: string | null, files: File[], replaceId?: string): Promise<ImportResult[]> {
  const account = await authAccount(token);
  if (files.length === 0) throw new GameError(400, "Choisis au moins un fichier CSV.");
  const existing = await store().listLibraryFiles(account.id);
  const target = replaceId ? existing.find((f) => f.id === replaceId) : undefined;
  if (replaceId && !target) throw new GameError(404, "Ce fichier n'existe plus : recharge la page.");
  if (replaceId && files.length > 1) throw new GameError(400, "Choisis un seul fichier pour le remplacer.");
  const results: ImportResult[] = [];
  let count = existing.length;
  const names = existing.filter((f) => f.id !== replaceId).map((f) => f.filename);
  // Titres déjà connus, pour dire combien sont vraiment nouveaux (le fichier remplacé ne compte pas).
  // Les titres d'origine retirés ne comptent pas comme déjà là : réimportés, ils sont nouveaux.
  const known = libraryKeys([withoutExcluded(builtinLibrary(account.id), account.excluded), ...existing.filter((f) => f.id !== replaceId).map((f) => f.tracks)].flat());

  for (const file of files) {
    const original = file.name.replace(/[\\/]/g, "_").slice(0, 120) || "bibliotheque.csv";
    const filename = uniqueName(original, names);
    const fail = (error: string) => results.push({ filename, ok: false, kept: 0, rows: 0, skipped: {}, error });
    if (!/\.(csv|tsv|txt)$/i.test(filename)) {
      fail("Ce n'est pas un fichier CSV (.csv, .tsv ou .txt).");
      continue;
    }
    if (file.size > MAX_CSV_BYTES) {
      fail("Fichier trop gros (4 Mo maximum).");
      continue;
    }
    const { tracks, report } = importFile(filename, new Uint8Array(await file.arrayBuffer()));
    if (tracks.length === 0) {
      const why = Object.entries(report.skipped)
        .map(([reason, n]) => `${n} ${reason}`)
        .join(", ");
      fail(`Aucun titre trouvé${why ? ` (${why})` : ""}. Il faut au moins une colonne titre et une colonne artiste.`);
      continue;
    }
    const previous = target;
    if (!previous && count >= MAX_FILES) {
      fail(`${MAX_FILES} fichiers maximum : supprime-en un avant d'en ajouter.`);
      continue;
    }
    // Doublons dans le fichier : comptés comme dans `npm run normalize`, pour que les nombres tombent juste.
    const { tracks: unique, duplicates } = mergeTracks([tracks]);
    const skipped = duplicates ? { ...report.skipped, "doublons (même titre et même artiste)": duplicates } : report.skipped;
    const row: LibraryFileRow = {
      id: previous?.id ?? randomUUID(),
      account_id: account.id,
      filename,
      tracks: unique,
      report: { encoding: report.encoding, rows: report.rows, kept: unique.length, skipped },
      uploaded_at: nowIso(),
    };
    await store().saveLibraryFile(row);
    if (!previous) count++;
    names.push(filename);
    let fresh = 0;
    for (const key of libraryKeys(unique)) {
      if (key.startsWith("dz:") || key.startsWith("isrc:")) continue;
      if (!known.has(key)) fresh++;
      known.add(key);
    }
    results.push({ filename, ok: true, kept: unique.length, rows: report.rows, skipped, fresh, replaced: Boolean(previous) });
  }
  await refreshCount(account.id);
  return results;
}

export async function removeLibraryFile(token: string | null, fileId: string) {
  const account = await authAccount(token);
  await store().deleteLibraryFile(account.id, fileId);
  await refreshCount(account.id);
}

// ---------------------------------------------------------------------------
// Photo de profil (recadrée et réduite par le navigateur avant l'envoi)

/** Type d'image d'après ses premiers octets : on ne croit pas l'extension ni l'en-tête. */
export function imageType(data: Uint8Array): string | null {
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...data.subarray(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function setAvatar(token: string | null, data: Uint8Array) {
  const account = await authAccount(token);
  if (data.length > MAX_AVATAR_BYTES) throw new GameError(400, "Photo trop lourde (512 Ko maximum).");
  const type = imageType(data);
  if (!type) throw new GameError(400, "Format de photo non reconnu (JPEG, PNG ou WebP).");
  await store().putAvatar(account.id, data);
  await store().updateAccount(account.id, { avatar_type: type, avatar_version: Date.now() });
}

export async function removeAvatar(token: string | null) {
  const account = await authAccount(token);
  await store().deleteAvatar(account.id);
  await store().updateAccount(account.id, { avatar_type: null, avatar_version: null });
}

/** Photo d'un profil, pour la route publique /api/avatars/[id]. */
export async function avatarOf(id: string): Promise<{ data: Uint8Array; type: string } | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(id)) return null;
  const account = await store().getAccount(id);
  if (!account?.avatar_type) return null;
  const data = await store().getAvatar(id);
  return data ? { data, type: account.avatar_type } : null;
}
