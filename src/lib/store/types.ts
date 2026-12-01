import type { LibraryTrack } from "../import";
import type { TitleId } from "../titles";
import type { HistoryGame, RoomStatus, Settings, TrackStatus } from "../types";

export type PrepState = {
  target: number;
  /** Graine du tirage, nouvelle à chaque partie (sinon « Rejouer » retirerait les mêmes morceaux). */
  seed?: string;
  /** Nombre de candidats déjà essayés dans la bibliothèque de chaque personne. */
  cursor: Record<string, number>;
  /** Personnes qui n'ont plus assez de morceaux inédits : on les autorise à repasser des morceaux déjà joués. */
  relaxed?: string[];
  exhausted: string[];
  picksImported: boolean;
  /** Mode difficile : LRCLIB n'a pas répondu, on a arrêté de vérifier les paroles pour cette partie. */
  lyricsDown?: boolean;
  /** Mode difficile : morceaux choisis à la main écartés faute de paroles (« titre (personne) »). */
  noLyricsPicks?: string[];
  /** Mode pochette : morceaux choisis à la main écartés, leur album est déjà dans la partie. */
  sameCoverPicks?: string[];
  /** Partie filtrée par style : morceaux d'un autre style cherchés sur Deezer, par personne. */
  styleMisses?: Record<string, number>;
  /** Partie filtrée par style : morceaux choisis à la main écartés (« titre (personne) »). */
  offStylePicks?: string[];
};

export type RoomRow = {
  id: string;
  code: string;
  host_player_id: string | null;
  status: RoomStatus;
  present_persons: string[];
  settings: Settings;
  prep: PrepState | null;
  notes: string[];
  /** Morceaux déjà joués dans ce salon (clés titre|artiste et "dz:<id>"), évités aux parties suivantes. */
  played?: string[];
  current_index: number;
  created_at: string;
  updated_at: string;
};

export type PlayerRow = {
  id: string;
  room_id: string;
  token: string;
  pseudo: string;
  person_id: string;
  ready: boolean;
  joined_at: string;
  /** Dernière fois que son navigateur a demandé l'état du salon (ms). Sert à repérer les salons vides. */
  seen_at?: number | null;
};

export type PickRow = {
  id: string;
  room_id: string;
  person_id: string;
  deezer_id: number;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  created_at: string;
};

export type TrackRow = {
  id: string;
  room_id: string;
  /** Personne pour qui le morceau a été tiré (sert à l'équité). */
  drawn_for: string;
  /** Toutes les personnes présentes qui ont ce morceau. Jamais envoyé avant la révélation. */
  owners: string[];
  dedupe_key: string;
  deezer_id: number;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  position: number | null;
  status: TrackStatus;
  starts_at: number | null;
  vote_ends_at: number | null;
  revealed_at: number | null;
  scoreboard_at: number | null;
  /** Style Deezer de l'album (« Rap/Hip Hop », « Metal »…), cherché à la révélation. Absent avant. */
  genre?: string | null;
  created_at: string;
};

export type TrackTiming = Partial<Pick<TrackRow, "status" | "starts_at" | "vote_ends_at" | "revealed_at" | "scoreboard_at">>;

export type VoteRow = {
  id: string;
  room_id: string;
  track_id: string;
  player_id: string;
  voted_person: string;
  points: number | null;
  /** Heure serveur (ms) du dernier choix : sert au bonus de rapidité. Absente sur les anciens votes. */
  voted_at?: number | null;
  created_at: string;
};

/** Pouce d'un joueur sur un morceau de la partie (j'aime / j'aime pas). */
export type RatingRow = {
  id: string;
  room_id: string;
  track_id: string;
  player_id: string;
  value: 1 | -1;
  created_at: string;
};

/**
 * Statistiques cumulées d'une personne, partie après partie (les salons, eux, disparaissent).
 * Gardées avec les profils : data/accounts/stats.json, ou la table person_stats.
 */
export type PersonStats = {
  person_id: string;
  /** Parties terminées, et parties finies à la 1re place (égalités comprises). */
  games: number;
  wins: number;
  /** Manches où la personne a voté, et bonnes réponses. */
  rounds: number;
  correct: number;
  points: number;
  best_game: number | null;
  /** Bonne réponse la plus rapide (ms). */
  fastest_ms: number | null;
  /** Styles de SES morceaux passés en partie : style Deezer → nombre de morceaux. */
  genres: Record<string, number>;
  /** Styles de tous les morceaux entendus en partie. */
  heard: Record<string, number>;
  /** Pouces reçus par ses morceaux (les siens ne comptent pas). */
  likes: number;
  dislikes: number;
  /** Titres de fin de partie gagnés. */
  titles: Partial<Record<TitleId, number>>;
  updated_at: string;
};

/** Partie terminée, dans l'historique (data/accounts/games.json, ou la table games). */
export type GameRow = {
  id: string;
  finished_at: string;
  /** Personnes qui ont joué : sert à retrouver « mes parties ». */
  persons: string[];
  game: HistoryGame;
};

export type CacheRow = {
  key: string;
  deezer_id: number | null;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  /** Styles Deezer de l'album ([] : aucun). Absent tant qu'on ne les a pas cherchés. */
  genres?: string[] | null;
  checked_at: string;
};

export type RoomPatch = Partial<Omit<RoomRow, "id" | "code" | "created_at">>;

/** Profil créé depuis le jeu (ou profil d'origine protégé par un mot de passe). */
export type AccountRow = {
  /** Identifiant de la personne (prénom simplifié), le même que dans les salons. */
  id: string;
  name: string;
  /** scrypt, « sel:empreinte » en hexadécimal. */
  password_hash: string;
  /** Empreintes SHA-256 des jetons de session encore valides. */
  session_hashes: string[];
  /**
   * Heures (ms) des derniers essais de mot de passe, pour limiter les essais (login-throttle.ts).
   * Chaque essai est compté avant la vérification ; la liste est vidée quand le mot de passe est bon.
   */
  failed_logins?: number[];
  /** Type MIME de la photo de profil, null sans photo. */
  avatar_type: string | null;
  /** Change à chaque nouvelle photo, pour que les navigateurs la rechargent. */
  avatar_version: number | null;
  /** Couleur du contour de la photo (palette de profile-style.ts), absente sans personnalisation. */
  color?: string | null;
  /** Phrase d'accroche, une ligne de 60 caractères maximum. */
  tagline?: string | null;
  /** Nombre de titres après fusion des imports, null sans import. */
  library_count: number | null;
  /** Taille de la bibliothèque d'origine lors de ce calcul : si elle change, le nombre est recalculé. */
  library_base?: number | null;
  /** Titres de la bibliothèque d'origine retirés depuis le jeu (clés titre|artiste). */
  excluded?: string[];
  /** Artistes exclus de mes parties (noms tels qu'affichés) : leurs titres ne sont jamais tirés chez moi. */
  excluded_artists?: string[];
  created_at: string;
  updated_at: string;
};

export type AccountPatch = Partial<Omit<AccountRow, "id" | "created_at">>;

export type LibraryFileReport = { encoding: string; rows: number; kept: number; skipped: Record<string, number> };

/** Fichier CSV importé depuis le jeu, déjà converti : le CSV lui-même n'est pas gardé. */
export type LibraryFileRow = {
  id: string;
  account_id: string;
  filename: string;
  tracks: LibraryTrack[];
  report: LibraryFileReport;
  uploaded_at: string;
};

export interface Store {
  readonly kind: "local" | "supabase";
  createRoom(row: RoomRow): Promise<void>;
  getRoom(code: string): Promise<RoomRow | null>;
  updateRoom(id: string, patch: RoomPatch): Promise<void>;
  /** Mise à jour conditionnelle : ne s'applique que si le statut vaut `from`. */
  transitionRoom(id: string, from: RoomRow["status"], patch: RoomPatch): Promise<boolean>;
  deleteOldRooms(before: string): Promise<void>;
  /** Tous les salons modifiés depuis `since`, quel que soit leur statut. */
  listRecentRooms(since: string): Promise<RoomRow[]>;
  /** Supprime un salon avec ses joueurs, morceaux et votes. */
  deleteRoom(id: string, code: string): Promise<void>;

  listPlayers(roomId: string): Promise<PlayerRow[]>;
  getPlayerByToken(roomId: string, token: string): Promise<PlayerRow | null>;
  /** false si la personne est déjà prise dans ce salon. */
  insertPlayer(row: PlayerRow): Promise<boolean>;
  updatePlayer(id: string, patch: Partial<Pick<PlayerRow, "pseudo" | "ready">>): Promise<void>;
  deletePlayer(id: string): Promise<void>;
  /** Note que le joueur est encore là (sans prévenir les autres navigateurs). */
  touchPlayer(id: string, at: number): Promise<void>;
  /**
   * Reprend la place du joueur de cette personne (nouveau jeton, mêmes points), seulement s'il
   * n'a plus donné signe de vie depuis `staleBefore` (ms). false s'il est revenu entre-temps.
   */
  resumePlayer(roomId: string, personId: string, staleBefore: number, patch: Pick<PlayerRow, "token" | "pseudo" | "seen_at">): Promise<boolean>;

  listPicks(roomId: string): Promise<PickRow[]>;
  insertPick(row: PickRow): Promise<boolean>;
  deletePick(roomId: string, id: string, personId: string): Promise<void>;

  listTracks(roomId: string): Promise<TrackRow[]>;
  /** false si le morceau est déjà dans la partie (même ID Deezer ou même clé). */
  insertTrack(row: TrackRow): Promise<boolean>;
  updateTrack(id: string, patch: TrackTiming & Partial<Pick<TrackRow, "position" | "genre">>): Promise<void>;
  transitionTrack(id: string, from: TrackStatus, patch: TrackTiming): Promise<boolean>;
  /** Change la fin du vote seulement si elle vaut encore `expected` (deux votes en même temps). */
  shrinkVoteEnd(id: string, expected: number, next: number): Promise<boolean>;
  deleteTracks(ids: string[]): Promise<void>;
  resetGame(roomId: string): Promise<void>;

  listVotes(roomId: string): Promise<VoteRow[]>;
  upsertVote(row: VoteRow): Promise<void>;
  setVotePoints(points: { id: string; points: number }[]): Promise<void>;

  cacheGet(keys: string[]): Promise<Map<string, CacheRow>>;
  cachePut(rows: CacheRow[]): Promise<void>;

  listAccounts(): Promise<AccountRow[]>;
  getAccount(id: string): Promise<AccountRow | null>;
  /** false si l'identifiant est déjà pris. */
  insertAccount(row: AccountRow): Promise<boolean>;
  updateAccount(id: string, patch: AccountPatch): Promise<void>;
  /**
   * Compte un essai de mot de passe en une seule opération : ajoute `at` à `failed_logins`, oublie
   * les heures avant `since`, garde les `keep` dernières, et renvoie la liste à jour (null si le
   * profil n'existe pas). Des essais envoyés en même temps ne peuvent donc pas s'écraser.
   */
  recordLoginAttempt(id: string, at: number, since: number, keep: number): Promise<number[] | null>;
  /** Supprime aussi les fichiers importés et la photo. */
  deleteAccount(id: string): Promise<void>;

  listLibraryFiles(accountId: string): Promise<LibraryFileRow[]>;
  saveLibraryFile(row: LibraryFileRow): Promise<void>;
  deleteLibraryFile(accountId: string, id: string): Promise<void>;

  getAvatar(accountId: string): Promise<Uint8Array | null>;
  putAvatar(accountId: string, data: Uint8Array): Promise<void>;
  deleteAvatar(accountId: string): Promise<void>;

  listRatings(roomId: string): Promise<RatingRow[]>;
  /** Pose ou change le pouce d'un joueur sur un morceau (un seul par morceau). */
  setRating(row: RatingRow): Promise<void>;
  deleteRating(trackId: string, playerId: string): Promise<void>;

  /** Statistiques de ces personnes (absentes de la liste si elles n'ont encore fini aucune partie). */
  getPersonStats(personIds: string[]): Promise<PersonStats[]>;
  savePersonStats(rows: PersonStats[]): Promise<void>;

  /** Ajoute une partie terminée à l'historique. */
  saveGame(row: GameRow): Promise<void>;
  /** Les dernières parties où cette personne a joué, de la plus récente à la plus ancienne. */
  listGames(personId: string, limit: number): Promise<GameRow[]>;
}
