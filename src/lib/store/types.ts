import type { RoomStatus, Settings, TrackStatus } from "../types";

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

export type CacheRow = {
  key: string;
  deezer_id: number | null;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  checked_at: string;
};

export type RoomPatch = Partial<Omit<RoomRow, "id" | "code" | "created_at">>;

export interface Store {
  readonly kind: "local" | "supabase";
  createRoom(row: RoomRow): Promise<void>;
  getRoom(code: string): Promise<RoomRow | null>;
  listOpenRooms(since: string): Promise<RoomRow[]>;
  updateRoom(id: string, patch: RoomPatch): Promise<void>;
  /** Mise à jour conditionnelle : ne s'applique que si le statut vaut `from`. */
  transitionRoom(id: string, from: RoomRow["status"], patch: RoomPatch): Promise<boolean>;
  deleteOldRooms(before: string): Promise<void>;

  listPlayers(roomId: string): Promise<PlayerRow[]>;
  getPlayerByToken(roomId: string, token: string): Promise<PlayerRow | null>;
  /** false si la personne est déjà prise dans ce salon. */
  insertPlayer(row: PlayerRow): Promise<boolean>;
  updatePlayer(id: string, patch: Partial<Pick<PlayerRow, "pseudo" | "ready">>): Promise<void>;
  deletePlayer(id: string): Promise<void>;

  listPicks(roomId: string): Promise<PickRow[]>;
  insertPick(row: PickRow): Promise<boolean>;
  deletePick(roomId: string, id: string, personId: string): Promise<void>;

  listTracks(roomId: string): Promise<TrackRow[]>;
  /** false si le morceau est déjà dans la partie (même ID Deezer ou même clé). */
  insertTrack(row: TrackRow): Promise<boolean>;
  updateTrack(id: string, patch: TrackTiming & Partial<Pick<TrackRow, "position">>): Promise<void>;
  transitionTrack(id: string, from: TrackStatus, patch: TrackTiming): Promise<boolean>;
  deleteTracks(ids: string[]): Promise<void>;
  resetGame(roomId: string): Promise<void>;

  listVotes(roomId: string): Promise<VoteRow[]>;
  upsertVote(row: VoteRow): Promise<void>;
  setVotePoints(points: { id: string; points: number }[]): Promise<void>;

  cacheGet(keys: string[]): Promise<Map<string, CacheRow>>;
  cachePut(rows: CacheRow[]): Promise<void>;
}
