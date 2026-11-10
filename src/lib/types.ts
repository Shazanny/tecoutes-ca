// Types partagés entre le serveur et le navigateur.

export type AudioMode = "all" | "host";

export type Settings = {
  /** Nombre de morceaux tirés par personne présente. */
  tracksPerPerson: number;
  /** Afficher qui a déjà voté pendant un morceau. */
  showVoteCount: boolean;
  /** "all" : chaque PC joue l'extrait (synchronisé). "host" : seulement le PC de l'hôte. */
  audioMode: AudioMode;
  /** Temps pour voter, en secondes (0 = pas de limite). */
  voteSeconds: number;
  /** Enchaîner tout seul révélation → classement → manche suivante. */
  autoAdvance: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  tracksPerPerson: 5,
  showVoteCount: true,
  audioMode: "all",
  voteSeconds: 30,
  autoAdvance: true,
};

export const VOTE_SECONDS_CHOICES = [15, 20, 30, 45, 0] as const;

/** Durées des phases d'une manche (ms). */
export const TIMING = {
  intro: 4000,
  reveal: 9000,
  scoreboard: 7000,
} as const;

/** Durée d'un extrait Deezer (ms). Sert aussi de fenêtre au bonus de rapidité sans limite de temps. */
export const PREVIEW_MS = 30_000;

export type RoomStatus = "lobby" | "preparing" | "playing" | "finished";
/** Une manche : voting (annonce puis vote) → revealed → scoreboard. */
export type TrackStatus = "pending" | "voting" | "revealed" | "scoreboard";

export type PublicPerson = {
  id: string;
  name: string;
  avatar: string;
  libraryCount: number;
  /** Profil protégé par un mot de passe (créé depuis le jeu ou réclamé). */
  hasAccount: boolean;
};

/** Mon profil, vu par moi seul : la liste des titres n'est jamais envoyée aux autres. */
export type AccountView = {
  id: string;
  name: string;
  avatar: string;
  hasPhoto: boolean;
  /** Profil d'origine (data/persons.json) : on ne peut ni le renommer ni le supprimer. */
  builtin: boolean;
  /** Titres venant des exports d'origine (data/players), avant les imports faits dans le jeu. */
  builtinCount: number;
  files: { id: string; filename: string; uploadedAt: string; rows: number; kept: number; skipped: Record<string, number> }[];
  /** Bibliothèque complète après fusion et retrait des doublons. `source` : id du fichier, ou null pour l'origine. */
  tracks: { title: string; artist: string; source: string | null }[];
};

export type ImportResult = { filename: string; ok: boolean; kept: number; rows: number; skipped: Record<string, number>; error?: string };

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
  /** Détail des points : base + difficulté + rapidité ; `ms` = temps de réponse depuis le début de l'extrait. */
  votes: { playerId: string; personId: string; points: number; difficulty: number; speed: number; ms: number }[];
};

export type RoundView = {
  index: number;
  total: number;
  trackId: string;
  status: TrackStatus;
  /** Heure serveur (ms) à laquelle l'extrait démarre (fin de l'annonce de la manche). */
  startsAt: number | null;
  /** Fin du vote (null = pas de limite). */
  voteEndsAt: number | null;
  /** Fin de la phase en cours quand l'enchaînement est automatique (révélation, classement). */
  phaseEndsAt: number | null;
  /** Dernière manche de la partie. */
  isLast: boolean;
  myVote: string | null;
  /** Mon temps de réponse (ms depuis le début de l'extrait), pour le bonus de rapidité. */
  myVoteMs: number | null;
  /** Absent si l'hôte a masqué les votes. */
  votedPlayerIds?: string[];
  reveal?: RevealView;
};

export type PrepView = {
  target: number;
  found: Record<string, number>;
  exhausted: string[];
};

export type ScoreView = {
  playerId: string;
  points: number;
  correct: number;
  /** Bonnes réponses d'affilée (jusqu'à la dernière manche révélée). */
  streak: number;
  /** Points gagnés à la manche en cours (0 tant qu'elle n'est pas révélée). */
  roundPoints: number;
};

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
