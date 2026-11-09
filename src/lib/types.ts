// Types partagés entre le serveur et le navigateur.

export type AudioMode = "all" | "host";

export type Settings = {
  /** Nombre de morceaux tirés par personne présente. */
  tracksPerPerson: number;
  /** Afficher qui a déjà voté pendant un morceau. */
  showVoteCount: boolean;
  /** "all" : chaque PC joue l'extrait (synchronisé). "host" : seulement le PC de l'hôte. */
  audioMode: AudioMode;
};

export const DEFAULT_SETTINGS: Settings = { tracksPerPerson: 5, showVoteCount: true, audioMode: "all" };

export type RoomStatus = "lobby" | "preparing" | "playing" | "finished";
export type TrackStatus = "pending" | "voting" | "revealed";

export type PublicPerson = {
  id: string;
  name: string;
  avatar: string;
  libraryCount: number;
};

export type PublicPlayer = {
  id: string;
  pseudo: string;
  personId: string;
  isHost: boolean;
  ready: boolean;
};

export type PickView = { id: string; title: string; artist: string; cover: string | null };

export type RevealView = {
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  owners: string[];
  votes: { playerId: string; personId: string; points: number }[];
};

export type RoundView = {
  index: number;
  total: number;
  trackId: string;
  status: TrackStatus;
  /** Heure serveur (ms) à laquelle l'extrait démarre. */
  startsAt: number | null;
  myVote: string | null;
  /** Absent si l'hôte a masqué les votes. */
  votedPlayerIds?: string[];
  reveal?: RevealView;
};

export type PrepView = {
  target: number;
  found: Record<string, number>;
  exhausted: string[];
};

export type ScoreView = { playerId: string; points: number; correct: number };

export type RecapView = {
  personId: string;
  tracks: { title: string; artist: string; cover: string | null; foundBy: string[] }[];
}[];

export type RoomState = {
  serverNow: number;
  version: number;
  realtime: boolean;
  code: string;
  status: RoomStatus;
  settings: Settings;
  presentPersons: PublicPerson[];
  players: PublicPlayer[];
  /** Personnes déjà prises par un joueur. */
  takenPersons: string[];
  me: { playerId: string; personId: string; pseudo: string; isHost: boolean } | null;
  /** Morceaux choisis à la main (seulement les miens). */
  myPicks: PickView[];
  pickCounts: Record<string, number>;
  /** Personnes dont on peut voter (celles qui ont des morceaux dans la partie). */
  candidates: string[];
  notes: string[];
  prep: PrepView | null;
  round: RoundView | null;
  scores: ScoreView[];
  recap: RecapView | null;
};

export type OpenRoom = {
  code: string;
  hostPseudo: string;
  persons: string[];
  playerCount: number;
};
