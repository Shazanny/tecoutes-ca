-- Schéma Supabase de « Qui écoute ça ? »
-- À coller dans Supabase > SQL Editor > New query, puis « Run ».
-- On peut le relancer sans risque : il ne recrée que ce qui manque.
--
-- Sécurité : RLS activé partout, aucune politique pour les tables de jeu.
-- Seul le serveur (clé service_role) peut les lire, donc le propriétaire
-- d'un morceau n'est jamais lisible depuis le navigateur.
-- La seule table lisible publiquement est room_signals (code + numéro de version),
-- qui sert au temps réel : quand elle change, les navigateurs redemandent l'état au serveur.

create table if not exists rooms (
  id uuid primary key,
  code text not null unique,
  host_player_id uuid,
  status text not null check (status in ('lobby', 'preparing', 'playing', 'finished')),
  present_persons text[] not null default '{}',
  settings jsonb not null,
  prep jsonb,
  notes text[] not null default '{}',
  -- Morceaux déjà joués dans ce salon, évités quand on rejoue.
  played text[] not null default '{}',
  current_index int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Pour une base créée avec une version précédente du schéma.
alter table rooms add column if not exists played text[] not null default '{}';

create table if not exists players (
  id uuid primary key,
  room_id uuid not null references rooms(id) on delete cascade,
  token text not null unique,
  pseudo text not null,
  person_id text not null,
  ready boolean not null default false,
  joined_at timestamptz not null default now(),
  seen_at bigint,
  unique (room_id, person_id)
);
alter table players add column if not exists seen_at bigint;

create table if not exists picks (
  id uuid primary key,
  room_id uuid not null references rooms(id) on delete cascade,
  person_id text not null,
  deezer_id bigint not null,
  title text not null,
  artist text not null,
  album text not null default '',
  cover text,
  created_at timestamptz not null default now(),
  unique (room_id, person_id, deezer_id)
);

create table if not exists tracks (
  id uuid primary key,
  room_id uuid not null references rooms(id) on delete cascade,
  drawn_for text not null,
  owners text[] not null,
  dedupe_key text not null,
  deezer_id bigint not null,
  title text not null,
  artist text not null,
  album text not null default '',
  cover text,
  position int,
  status text not null check (status in ('pending', 'voting', 'revealed', 'scoreboard')),
  -- Heures (ms) : début de l'extrait, fin du vote, révélation, classement.
  starts_at bigint,
  vote_ends_at bigint,
  revealed_at bigint,
  scoreboard_at bigint,
  created_at timestamptz not null default now(),
  -- Pas de doublon dans une même partie.
  unique (room_id, deezer_id),
  unique (room_id, dedupe_key)
);

-- Pour une base créée avec une version précédente du schéma.
alter table tracks add column if not exists vote_ends_at bigint;
alter table tracks add column if not exists revealed_at bigint;
alter table tracks add column if not exists scoreboard_at bigint;
alter table tracks drop constraint if exists tracks_status_check;
alter table tracks add constraint tracks_status_check check (status in ('pending', 'voting', 'revealed', 'scoreboard'));
-- Style Deezer de l'album, cherché à la révélation (statistiques d'écoute).
alter table tracks add column if not exists genre text;

create table if not exists votes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  track_id uuid not null references tracks(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  voted_person text not null,
  points int,
  voted_at bigint,
  created_at timestamptz not null default now(),
  unique (track_id, player_id)
);
alter table votes add column if not exists voted_at bigint;

-- Correspondances Deezer déjà trouvées (accélère les parties suivantes).
create table if not exists deezer_cache (
  key text primary key,
  deezer_id bigint,
  title text not null default '',
  artist text not null default '',
  album text not null default '',
  cover text,
  checked_at timestamptz not null default now()
);
-- Styles Deezer de l'album (page Bibliothèque, parties filtrées par style). null : pas encore cherchés.
alter table deezer_cache add column if not exists genres text[];

-- Profils créés depuis le jeu. Les CSV sont convertis à l'import : seuls les titres sont gardés.
create table if not exists accounts (
  id text primary key,
  name text not null,
  password_hash text not null,
  session_hashes text[] not null default '{}',
  avatar_type text,
  avatar_version bigint,
  library_count int,
  library_base int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table accounts add column if not exists library_base int;
-- Personnalisation : couleur du contour de la photo et phrase d'accroche.
alter table accounts add column if not exists color text;
alter table accounts add column if not exists tagline text;

create table if not exists account_files (
  id uuid primary key,
  account_id text not null references accounts(id) on delete cascade,
  filename text not null,
  tracks jsonb not null default '[]',
  report jsonb not null default '{}',
  uploaded_at timestamptz not null default now()
);

-- Titres de la bibliothèque d'origine retirés depuis le jeu (clés titre|artiste).
alter table accounts add column if not exists excluded text[] not null default '{}';
-- Artistes exclus de ses parties (page Bibliothèque) : leurs titres ne sont jamais tirés chez soi.
alter table accounts add column if not exists excluded_artists text[] not null default '{}';

create table if not exists account_avatars (
  account_id text primary key references accounts(id) on delete cascade,
  data text not null
);

-- Heures des derniers mots de passe faux (limite d'essais par profil).
alter table accounts add column if not exists failed_logins bigint[] not null default '{}';

-- Compte un essai de mot de passe en une seule opération (les essais simultanés ne s'écrasent
-- pas) : ajoute p_at, oublie les heures avant p_since, garde les p_keep dernières. Réservée au
-- serveur (clé service_role) : personne ne peut l'appeler avec la clé publique.
create or replace function record_login_attempt(p_id text, p_at bigint, p_since bigint, p_keep int)
returns bigint[]
language sql
as $$
  update accounts
     set failed_logins = (
       select coalesce(array_agg(t order by t), '{}')
         from (select t from unnest(array_append(failed_logins, p_at)) as t
                where t >= p_since order by t desc limit p_keep) as recent
     )
   where id = p_id
  returning failed_logins;
$$;
revoke execute on function record_login_attempt(text, bigint, bigint, int) from public, anon, authenticated;

create table if not exists room_signals (
  code text primary key,
  version bigint not null default 0
);

-- Pouces (j'aime / j'aime pas) posés sur les morceaux pendant la partie.
create table if not exists ratings (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  track_id uuid not null references tracks(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  unique (track_id, player_id)
);

-- Statistiques cumulées de chaque personne (parties, bonnes réponses, styles, titres gagnés).
-- Elles survivent aux salons, supprimés après 24 h.
create table if not exists person_stats (
  person_id text primary key,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- Historique des parties terminées (onglet « Historique » du profil). Tout y est déjà révélé.
create table if not exists games (
  id text primary key,
  finished_at timestamptz not null default now(),
  persons text[] not null default '{}',
  game jsonb not null default '{}'
);
create index if not exists games_persons_idx on games using gin (persons);

create index if not exists players_room_idx on players(room_id);
create index if not exists tracks_room_idx on tracks(room_id);
create index if not exists votes_room_idx on votes(room_id);
create index if not exists picks_room_idx on picks(room_id);
create index if not exists rooms_status_idx on rooms(status, updated_at);
create index if not exists account_files_account_idx on account_files(account_id);
create index if not exists ratings_room_idx on ratings(room_id);

alter table rooms enable row level security;
alter table players enable row level security;
alter table picks enable row level security;
alter table tracks enable row level security;
alter table votes enable row level security;
alter table deezer_cache enable row level security;
alter table room_signals enable row level security;
alter table accounts enable row level security;
alter table account_files enable row level security;
alter table account_avatars enable row level security;
alter table ratings enable row level security;
alter table person_stats enable row level security;
alter table games enable row level security;

drop policy if exists "lecture publique des signaux" on room_signals;
create policy "lecture publique des signaux" on room_signals for select to anon, authenticated using (true);

-- Temps réel : diffuser les changements de room_signals.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_signals'
  ) then
    alter publication supabase_realtime add table room_signals;
  end if;
end $$;
