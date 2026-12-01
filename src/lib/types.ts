// Types partagés entre le serveur et le navigateur.
import type { CalloutTone } from "./callouts";
import type { StyleId } from "./styles";
import type { GameTitle, TitleId } from "./titles";

export type AudioMode = "all" | "host";

/**
 * "audio" : l'extrait passe pendant le vote (classique).
 * "lyrics" : mode difficile, quelques lignes de paroles à la place du son ; l'extrait passe à la révélation.
 * "cover" : la pochette de l'album, floutée, qui se précise pendant le vote ; l'extrait passe à la révélation.
 */
export type GameMode = "audio" | "lyrics" | "cover";

export type Settings = {
  /** Nombre de morceaux tirés par personne présente. */
  tracksPerPerson: number;
  /** Afficher qui a déjà voté pendant un morceau. */
  showVoteCount: boolean;
  /** Titres de fin de partie (« Oreille absolue », « Goûts de chiotte »…), après le podium. */
  titles: boolean;
  /** "all" : chaque PC joue l'extrait (synchronisé). "host" : seulement le PC de l'hôte. */
  audioMode: AudioMode;
  /** Temps pour voter, en secondes (0 = pas de limite). */
  voteSeconds: number;
  /** Enchaîner tout seul révélation → classement → manche suivante. */
  autoAdvance: boolean;
  /** Classique (extrait audio), difficile (paroles) ou pochette floue. */
  mode: GameMode;
  /** Styles de la partie (« que du rap », « rock et metal »…). Vide : tous les styles. */
  styles: StyleId[];
};

export const DEFAULT_SETTINGS: Settings = {
  tracksPerPerson: 5,
  showVoteCount: true,
  titles: true,
  audioMode: "all",
  voteSeconds: 30,
  autoAdvance: true,
  mode: "audio",
  styles: [],
};

export const VOTE_SECONDS_CHOICES = [15, 20, 30, 45, 0] as const;

/** Durées des phases d'une manche (ms). */
export const TIMING = {
  intro: 4000,
  reveal: 13000,
  scoreboard: 7000,
} as const;

/** Durée d'un extrait Deezer (ms). Sert aussi de fenêtre au bonus de rapidité sans limite de temps. */
export const PREVIEW_MS = 30_000;

/** Pression sur le chrono (seulement avec un temps de vote limité). */
export const VOTE_RULES = {
  /** Chaque premier vote d'un joueur retire ce temps au chrono… */
  cutPerVote: 10_000,
  /** …sans jamais laisser moins que ça aux autres pour voter. */
  minLeftAfterCut: 5_000,
  /** Pendant ces dernières secondes, on ne peut plus changer d'avis. */
  lockLast: 5_000,
} as const;

/** Fenêtre du bonus de rapidité : le temps de vote choisi (pas le chrono raccourci), ou 30 s sans limite. */
export function speedWindowMs(settings: Settings): number {
  return settings.voteSeconds > 0 ? settings.voteSeconds * 1000 : PREVIEW_MS;
}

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
  /** Couleur du contour de la photo, choisie dans le profil (null : contour neutre). */
  color: string | null;
  /** Phrase d'accroche du profil. */
  tagline: string | null;
};

/** Mon profil, vu par moi seul : la liste des titres n'est jamais envoyée aux autres. */
export type AccountView = {
  id: string;
  name: string;
  avatar: string;
  hasPhoto: boolean;
  color: string | null;
  tagline: string | null;
  /** Profil d'origine (data/persons.json) : on ne peut ni le renommer ni le supprimer. */
  builtin: boolean;
  /** Titres venant des exports d'origine (data/players), avant les imports faits dans le jeu. */
  builtinCount: number;
  files: { id: string; filename: string; uploadedAt: string; rows: number; kept: number; skipped: Record<string, number> }[];
  /** Bibliothèque complète après fusion et retrait des doublons. `source` : id du fichier, ou null pour l'origine. */
  tracks: { title: string; artist: string; source: string | null }[];
  /** Titres de la bibliothèque d'origine retirés depuis le jeu (on peut les remettre). */
  excluded: number;
  /** Artistes exclus de mes parties : ils restent dans ma bibliothèque, mais ne sont jamais tirés chez moi. */
  excludedArtists: string[];
};

/** Pochette, album et styles d'un titre de ma bibliothèque, trouvés sur Deezer (page Bibliothèque). */
export type LibraryDetail = {
  /** false : introuvable sur Deezer, il ne passera pas en partie. */
  found: boolean;
  cover: string | null;
  album: string;
  /** Styles Deezer de l'album ; null : pas encore cherchés. */
  genres: string[] | null;
};

/** Une famille de styles proposée pour une partie, d'après les morceaux des personnes présentes. */
export type StyleOption = {
  id: StyleId;
  /** Morceaux des personnes présentes dont on connaît déjà le style et qui sont de cette famille. */
  tracks: number;
  /** Part de ces morceaux parmi ceux dont on connaît le style (0 à 100). */
  percent: number;
  /** Nombre de personnes présentes qui en ont au moins un. */
  persons: number;
};

/** Morceau Deezer proposé quand on ajoute un son par lien ou par recherche. */
export type TrackCandidate = { deezerId: number; title: string; artist: string; cover: string | null; owned?: boolean };

export type ImportResult = {
  filename: string;
  ok: boolean;
  kept: number;
  rows: number;
  skipped: Record<string, number>;
  /** Titres qui n'étaient pas encore dans la bibliothèque (les autres y étaient déjà). */
  fresh?: number;
  /** Le fichier en a remplacé un autre (bouton « Remplacer »). */
  replaced?: boolean;
  error?: string;
};

export type PublicPlayer = {
  id: string;
  pseudo: string;
  personId: string;
  isHost: boolean;
  ready: boolean;
  /** Son navigateur ne donne plus signe de vie depuis quelques secondes (onglet fermé, veille…). */
  absent: boolean;
};

export type PickView = { id: string; title: string; artist: string; cover: string | null };

/**
 * Un bout de ligne des paroles (mode difficile). `hidden` : mot du titre ou de l'artiste. Pendant le
 * vote, son texte n'est pas envoyé (seulement sa longueur, `size`) ; il apparaît à la révélation.
 */
export type LyricPart = { text: string; hidden?: boolean; size?: number };

/** Paroles du morceau en cours. `lines` vide (null) : pas de paroles trouvées, l'extrait audio prend le relais. */
export type LyricsView = { trackId: string; lines: LyricPart[][] | null; revealed: boolean };

export type RevealView = {
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  owners: string[];
  /** Style Deezer de l'album (« Rap/Hip Hop »…), null s'il n'est pas (encore) connu. */
  genre: string | null;
  /** Pouces de tout le monde sur ce morceau, visibles à la révélation. */
  ratings: { playerId: string; value: 1 | -1 }[];
  /** Détail des points : base + difficulté + rapidité ; `ms` = temps de réponse depuis le début de l'extrait. */
  votes: { playerId: string; personId: string; points: number; difficulty: number; speed: number; penalty: number; ms: number }[];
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
  /** Mon pouce sur ce morceau (j'aime / j'aime pas), null sans avis. */
  myRating: 1 | -1 | null;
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
  tracks: { title: string; artist: string; cover: string | null; foundBy: string[]; likes: number; dislikes: number; genre: string | null }[];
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
  /** Personnes déjà prises par un joueur présent. */
  takenPersons: string[];
  /** Personnes dont le joueur est absent : on peut reprendre leur place (avec leurs points) depuis un autre appareil. */
  resumablePersons: string[];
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
  /** Titres de fin de partie (« Oreille absolue », « Goûts de chiotte »…), quand la partie est finie. */
  titles: GameTitle[] | null;
};

export type OpenRoom = {
  code: string;
  hostPseudo: string;
  persons: string[];
  playerCount: number;
  status: Exclude<RoomStatus, "finished">;
  /** Partie en cours : manche actuelle (à partir de 0) et nombre total de manches. */
  round: { index: number; total: number } | null;
  /** Personnes présentes sans joueur (ou dont le joueur est absent) : elles peuvent encore rejoindre, même partie lancée. */
  freePersons: string[];
};

/** Une partie terminée, gardée dans l'historique (tout y est déjà révélé). */
export type HistoryGame = {
  id: string;
  code: string;
  finishedAt: string;
  mode: GameMode;
  styles: StyleId[];
  /** Joueurs, du premier au dernier. */
  players: { personId: string; pseudo: string; points: number; correct: number }[];
  /** Morceaux dans l'ordre de passage. `drawnFor` : la personne chez qui il a été tiré. `foundBy` : personnes qui ont trouvé. */
  tracks: { title: string; artist: string; album: string; cover: string | null; drawnFor: string; owners: string[]; genre: string | null; foundBy: string[] }[];
};

/** Mes statistiques cumulées, sur la page de mon profil. */
export type PersonStatsView = {
  games: number;
  wins: number;
  rounds: number;
  correct: number;
  /** Bonnes réponses, en % des manches où j'ai voté. */
  accuracy: number;
  points: number;
  /** Points par partie, en moyenne. */
  average: number;
  bestGame: number;
  fastestMs: number | null;
  /** Styles de mes morceaux passés en partie, puis de tout ce que j'ai entendu. */
  genres: { name: string; count: number; percent: number }[];
  heard: { name: string; count: number; percent: number }[];
  likes: number;
  dislikes: number;
  titles: { id: TitleId; emoji: string; name: string; tone: CalloutTone; count: number }[];
};
