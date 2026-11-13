# Qui écoute ça ?

Jeu musical entre amis, sur navigateur. Le jeu tire au hasard des morceaux dans les bibliothèques
des personnes présentes et fait écouter un extrait de 30 s. Chacun vote pour dire à qui appartient
le morceau. Les résultats tombent quand tout le monde a voté, avec un classement à la fin.

Chaque joueur est sur son PC. Un seul PC fait tourner le serveur et les autres s'y connectent
par le réseau local.

Pour essayer le jeu seul, avec de fausses personnes et des bots qui votent : `make simulation`
(voir [Partie de test](#partie-de-test-simulation)).

## Installer le jeu

Seul le PC qui fait tourner le serveur a besoin d'installer le jeu. Les autres joueurs n'ont besoin
que d'un navigateur, connecté au même réseau.

### Ce qu'il faut

- **Node.js 22.12 ou plus récent** (24 conseillé). Pour vérifier : `node -v`.
  - Windows : `winget install OpenJS.NodeJS.LTS`, ou l'installeur sur [nodejs.org](https://nodejs.org).
  - Mac : `brew install node`, ou l'installeur sur [nodejs.org](https://nodejs.org).

  Avec une version plus ancienne, `npm install` s'arrête et affiche la version demandée.
- **Git**. Windows : `winget install Git.Git`. Mac : déjà installé, sinon `xcode-select --install`.
- **L'accès au dépôt** : il est privé, il faut être membre de l'organisation Shazanny sur GitHub.
  Au premier `git clone`, Git demande de se connecter à GitHub. Avec la
  [CLI GitHub](https://cli.github.com) (`winget install GitHub.cli` ou `brew install gh`),
  `gh auth login` s'en occupe une fois pour toutes.

### Première installation

```bash
git clone https://github.com/Shazanny/tecoutes-ca.git
cd tecoutes-ca
npm install
cp .env.example .env.local   # facultatif : port, Supabase…
```

Sous Windows, il faut aussi ouvrir le pare-feu une fois (voir « Réseau » plus bas), sinon les autres
PC ne peuvent pas se connecter.

### Mettre à jour

```bash
git pull
npm install
```

`make` réinstalle tout seul les dépendances quand elles ont changé. `lancer.cmd` ne le fait qu'au
premier lancement : après un `git pull`, lancer `npm install` à la main.

**Le plus simple pour le PC serveur** : `make maj`, ou un double-clic sur `mettre-a-jour.cmd` sous
Windows. Il vérifie que le jeu est arrêté, sauvegarde les profils (voir plus bas) et s'arrête si la
sauvegarde échoue, puis passe sur `main` (la version stable), récupère la dernière version, réinstalle
les dépendances et construit le jeu. Ensuite, `lancer.cmd` ou `make`.

## Lancer une partie

```bash
npm run partie   # version optimisée, pour jouer
npm run dev      # mode développement, rechargement à chaud
```

Le terminal affiche les adresses à donner aux autres :

```
  Sur ce PC      : http://localhost:4747
  Sur le réseau  : http://quiecoute.local:4747
                   http://192.168.1.23:4747   (Wi-Fi)
```

1. Sur le PC qui lance le serveur, ouvrir `http://localhost:4747` puis **Créer un salon**.
   Cocher les personnes présentes, régler la partie, puis dire qui on est.
2. Les autres ouvrent `http://quiecoute.local:4747`, ou l'adresse IP si le nom ne marche pas.
   Le salon apparaît dans **Salons ouverts**. Chacun choisit qui il est dans le menu déroulant
   et un pseudo, ou coche « Utiliser mon prénom comme pseudo ».
3. Tout le monde clique sur **Je suis prêt**, ce qui active aussi le son du navigateur.
   L'hôte clique ensuite sur **Lancer la partie**.

L'hôte peut changer les personnes présentes depuis le salon : **Ajouter quelqu'un**, ou retirer une
personne qui ne s'est pas encore connectée. Pendant la partie aussi, avec « Ajouter ou retirer des
personnes » sous l'écran de jeu : une personne ajoutée peut rejoindre et voter, mais ses morceaux ne
sont pas dans la partie en cours. Ce n'est pas possible pendant le tirage des morceaux.

Une personne cochée au départ peut rejoindre même si la partie a commencé : le salon reste dans
**Salons ouverts** (« En cours · manche 3 sur 18 ») tant que quelqu'un peut encore le rejoindre.
Elle arrive à la manche en cours, avec 0 point.

**Joueur absent** : un joueur dont la page ne répond plus depuis 15 s (onglet fermé, PC en veille,
réseau coupé) est compté absent. S'il n'a pas voté, la manche ne l'attend plus : les résultats
tombent dès que les joueurs connectés ont voté, et il n'a pas le malus du propriétaire. Un joueur
connecté qui n'a pas encore cliqué, lui, est toujours attendu. S'il n'y a plus personne de
connecté, la partie attend que quelqu'un revienne.

**Reprendre sa place** : un absent peut revenir depuis un autre appareil ou un autre navigateur. Dans
« Qui es-tu ? », sa personne est marquée « absent : reprendre sa place ». Il garde ses points, et
son ancien onglet ne peut plus jouer. La place d'un joueur connecté, elle, ne peut pas être prise.

Un salon où plus personne n'a la page ouverte depuis 2 minutes est supprimé tout seul. L'hôte
peut aussi le supprimer tout de suite avec **Fermer le salon**.

`npm run partie` fait un build puis lance le serveur : le démarrage est plus long, mais la partie est
plus fluide qu'avec `npm run dev`.

Raccourcis pour la version optimisée :
- **Windows** : double-cliquer sur `lancer.cmd`. Il installe les dépendances au premier lancement.
  Fermer la fenêtre arrête le serveur.
- **make** : `make` lance la version optimisée, `make dev` le mode développement,
  `make simulation` une partie de test avec des bots, `make aide` liste le reste. Sous Windows, make s'installe avec `winget install ezwinports.make`.

Sans configuration, les parties et les profils sont enregistrés dans une base SQLite,
`data/accounts/qui-ecoute.sqlite` (le module `node:sqlite` intégré à Node : rien à installer). Au
premier lancement, les anciens fichiers JSON (`data/local-db/`, `data/accounts/*.json`) y sont repris,
sans être touchés. `QE_STORE=fichiers` dans `.env.local` revient aux fichiers JSON (aussi utilisés
automatiquement si Node est trop ancien pour `node:sqlite`).
Supabase est facultatif (voir plus bas). `QE_DATA_DIR` dans `.env.local` permet d'utiliser un autre
dossier que `data/`, par exemple pour tester sans toucher aux vraies parties.

## Partie de test (simulation)

Pour essayer le jeu seul, chercher des bugs ou tester une nouveauté sans réunir tout le monde :

```bash
make simulation      # ou : npm run simulation
```

Puis ouvrir `http://localhost:4848`, **Créer un salon**, cocher les personnes et choisir **Toi**.

- **Fausses personnes** : Toi, Alice (pop), Bastien (rock), Chloé (rap), Dylan (électro) et Emma (R&B).
  Leurs morceaux sont tirés au hasard dans les classements Deezer à chaque lancement : rien ne vient
  des bibliothèques des vrais joueurs, donc personne n'est spoilé. Alice et Emma ont un morceau en
  commun, pour tester les propriétaires multiples.
- **Bots** : dès que le salon existe, ils prennent les places libres, se disent prêts et votent au
  hasard, chacun à son rythme, avec un pouce une fois sur deux. Il leur arrive de ne pas voter ou de changer d'avis. Ce qu'ils font
  s'affiche dans le terminal. Ils rejoignent aussi une partie déjà lancée, et quittent le salon
  2 minutes après la fin de la partie ou après 5 minutes sans que rien ne bouge. Ils ne prennent
  jamais la place d'un humain absent : on peut fermer son 2e navigateur et revenir la reprendre.
- **Données à part** : tout est dans le dossier temporaire du système (`qui-ecoute-simulation`),
  recréé à chaque lancement. Les vraies parties, les profils et Supabase ne sont jamais touchés.
- **Hors ligne** : `SIM_HORS_LIGNE=1 make simulation` n'a pas besoin d'internet. Les fausses personnes
  piochent dans un catalogue fictif (`data/fixtures/faux-catalogue.json`, 180 morceaux inventés) et le
  serveur répond à la place de Deezer (`src/lib/fake-deezer.ts`). Les pochettes sont des carrés de
  couleur, les extraits sont muets. Pratique dans le train, ou pour tester sans dépendre de Deezer.
- **Options** : `SIM_BOTS=3 make simulation` laisse des places libres pour un deuxième navigateur,
  `SIM_PORT` change le port (4848), `SIM_TITRES` le nombre de morceaux par personne (30),
  `SIM_DIR` le dossier des données.

Si une simulation tourne déjà sur le port, la deuxième s'arrête sans toucher à ses données.
Il faut internet (Deezer). Ne pas lancer `make dev` en même temps : les deux utilisent le même
dossier `.next/`.

## Mode difficile : les paroles

<img src="docs/readme/doc/mode-paroles.svg" width="100%" alt="Mode difficile : quatre lignes de paroles (inventées pour l'exemple) arrivent une par une, le titre et l'artiste cachés par des barres rouges ; à la révélation, les mots cachés apparaissent et l'extrait part sur tous les PC.">

<details>
<summary><b>Tout le détail</b> : LRCLIB, choix des lignes, mots cachés, sans paroles</summary>

À choisir dans les réglages du salon (« Mode de jeu »). Pendant le vote, pas de son : quelques lignes
de paroles du morceau s'affichent, une par une. Le **titre et l'artiste sont cachés** (des barres
rouges à leur place) : il faut reconnaître la chanson à son texte, puis deviner à qui elle est.
L'extrait audio part **à la révélation**, en même temps sur tous les PC, et les mots cachés
apparaissent surlignés.

- Les paroles viennent de [LRCLIB](https://lrclib.net), une base libre, sans clé ni compte,
  appelée par le serveur. Le jeu cherche d'abord la correspondance exacte, puis vérifie le titre
  **et** l'artiste d'une recherche, comme pour Deezer.
- L'extrait fait 4 lignes consécutives (moins si elles sont longues), en évitant le tout début
  (souvent une intro parlée) et les passages où toutes les lignes sont identiques. Il est le même
  sur tous les PC : il dépend seulement du morceau.
- Pendant le vote, les mots cachés ne sont **pas envoyés** aux navigateurs (seulement leur longueur),
  et le serveur ne donne pas le lien de l'extrait audio : impossible de tricher avec la console.
- **Pas de paroles trouvées** (morceau instrumental, OST, titre trop rare) : l'extrait audio passe
  normalement pendant le vote pour ce morceau, et l'écran le signale.
- Les points, le chrono et les annonces ne changent pas.
- Le code : `src/lib/lyrics.ts` (LRCLIB), `src/lib/lyrics-excerpt.ts` (choix des lignes et
  masquage, testé dans `lyrics-excerpt.test.ts`), `src/components/game/Lyrics.tsx` (affichage).
</details>

## Réseau : si les autres n'arrivent pas à se connecter

Seul le PC qui lance le serveur est concerné.

- **Même réseau** : tout le monde doit être sur le même wifi ou la même box.
- **Pare-feu Windows** : ouvrir un PowerShell **en administrateur** dans le dossier du projet,
  puis lancer `npm run pare-feu`. Le script :
  - propose de passer le réseau en **Privé** s'il est en Public. Windows bloque Node.js sur
    les réseaux publics, même avec une règle ouverte ;
  - ouvre le port **4747** (TCP, le jeu) et le port **5353** (UDP, le nom `quiecoute.local`),
    uniquement sur les réseaux Privé et Domaine.

  Pour faire la même chose à la main : Paramètres > Réseau et Internet > Wi-Fi > ton réseau >
  « Réseau privé ». Puis, à la première fenêtre « Autoriser l'accès » de Node.js, cocher
  « Réseaux privés ».
- **`quiecoute.local` ne répond pas** : utiliser l'adresse IP affichée dans le terminal.
  Le nom passe par mDNS, que certains réseaux bloquent.
- **Wifi d'école ou de campus** : ces réseaux isolent souvent les appareils entre eux. Le plus
  simple est alors un partage de connexion depuis un téléphone, avec tous les PC connectés dessus.
- **Changer de port** : `PORT=5050` dans `.env.local`, puis relancer le pare-feu avec
  `powershell -ExecutionPolicy Bypass -File scripts/pare-feu.ps1 -Port 5050`.

## Déroulé et points

- **Nombre de morceaux** : l'hôte choisit le nombre de morceaux **par personne**. Tout le monde en a
  autant, même avec 1 500 titres d'un côté et 150 de l'autre. Quelqu'un qui n'a pas assez de
  morceaux trouvables sur Deezer joue avec ceux qu'il a, sans réduire les autres, et le salon
  l'indique. Sans aucun morceau, il joue seulement pour deviner. Il n'y a jamais de manche vide.
- L'ordre est mélangé : les morceaux de chacun sont étalés sur toute la partie, jamais deux fois de
  suite la même personne quand c'est possible.
- Chacun vote, y compris le propriétaire, qui peut voter pour lui-même : il faut se souvenir de
  ce qu'on a dans sa bibliothèque. On peut changer son vote jusqu'à 5 secondes de la fin, mais le
  chrono du bonus de rapidité repart du nouveau choix.
- **Chrono sous pression** (avec un temps de vote limité) : chaque premier vote retire 10 s au
  chrono, sans jamais laisser moins de 5 s aux autres. Dans les 5 dernières secondes, les votes
  sont verrouillés.
- **Plusieurs propriétaires** : si le morceau est dans la bibliothèque de plusieurs personnes,
  voter pour n'importe laquelle compte comme une bonne réponse.
- **Points** : une bonne réponse rapporte 50 points, plus deux bonus :
  - **difficulté**, jusqu'à +50 selon la part des joueurs qui se sont trompés : +0 si tout le
    monde a trouvé, +50 si on est seul à trouver ;
  - **rapidité**, jusqu'à +50 : le bonus baisse chaque seconde sur la durée de vote choisie
    (30 s sans limite), même si le chrono est raccourci par les votes. C'est le dernier choix
    qui compte : changer d'avis relance le chrono.

  Une mauvaise réponse rapporte 0, même rapide. Maximum : 150 par manche.
- **Malus du propriétaire** : −50 si le morceau est dans ta bibliothèque et que tu ne votes pas
  pour toi, ou que tu ne votes pas du tout (sauf si tu es arrivé pendant la manche ou si tu es
  absent). Avec plusieurs
  propriétaires, voter pour un autre propriétaire reste une bonne réponse, mais le malus s'ajoute.
  La révélation montre qui n'a pas reconnu son propre morceau. Le score peut devenir négatif.
- **À l'écran** : pendant le vote, le
  bonus de rapidité restant s'affiche en direct. À la révélation, chacun voit le détail de ses
  points et qui a été le plus rapide.
- **Une partie en manches**, comme un quiz :
  1. **Annonce** : « Manche 3 sur 18 », puis 3, 2, 1, GO! en pop-up plein écran style arcade (une couleur par étape).
  2. **Vote** : l'extrait démarre (ou les paroles s'affichent, en [mode difficile](#mode-difficile--les-paroles)) et un minuteur tourne (15, 20, 30 ou 45 s, ou sans limite).
     Plus on répond vite, plus on gagne de points. Les résultats tombent dès que tous les joueurs
     connectés ont voté (voir « Joueur absent »).
  3. **Révélation** : la pochette, à qui c'était, la répartition des votes, tes points en détail
     et le joueur le plus rapide. La répartition montre **qui a voté pour qui** : une barre par
     personne, avec dedans la photo et le nom de ceux qui l'ont choisie, et ceux qui n'ont pas voté.
     Ordre d'affichage : le morceau et à qui c'était, puis l'annonce (s'il y en a une), puis les
     votes ligne par ligne de haut en bas, et enfin ton résultat.
     Selon les votes, le mot d'une **annonce style arcade** claque seul à l'écran, puis se pose en
     petit badge avec une phrase qui explique en dessous.
     Une seule par manche : si plusieurs s'appliquent, **la plus rare gagne**. La fréquence vient de
     200 000 manches simulées.

     | Annonce | Quand | Fréquence |
     | --- | --- | --- |
     | **WTF ??** | Personne n'a trouvé, et au moins la moitié (et au moins 3 personnes) a voté pour la même mauvaise personne | 0,4 % |
     | **MYSTERY** | Personne n'a trouvé (sans piège commun ni réponses toutes différentes) | 2,6 % |
     | **MASTERCLASS** | Une seule bonne réponse sur au moins 3 votes, et ce n'est pas le propriétaire | 4,4 % |
     | **CHAOS** | Chacun a voté pour quelqu'un de différent (au moins 3 votes) | 9 % |
     | **PERFECT** | Tout le monde a voté et trouvé | 10 % |
     | **T'ÉCOUTES ÇA ?** | Seul le propriétaire a reconnu son morceau, sur au moins 3 votes | 12 % |
     | **LOOSER** | Un propriétaire a voté pour quelqu'un d'autre | 15 % |
     | **FLASH** | Une bonne réponse en moins de 2 secondes | 22 % |
     | **OBVIOUS** | Au moins 70 % de bonnes réponses, sur au moins 3 votes | 32 % |

     Les règles et les poids (`RARITY`) sont dans `src/lib/callouts.ts`.
  4. **Classement** : les places changent en direct, avec les points gagnés et les séries de
     bonnes réponses.
  5. Après la dernière manche, le **podium** se dévoile : 3e, 2e, puis 1er.
- **Enchaînement** : automatique par défaut, sinon c'est l'hôte qui avance. Dans les deux cas,
  l'hôte peut accélérer (« Révéler maintenant », « Voir le classement », « Manche suivante »).
- **Rejouer** : « Rejouer avec les mêmes joueurs » refait un tirage et évite les morceaux déjà
  passés dans ce salon.
- **Son** : par défaut, chaque PC joue l'extrait et tous démarrent à la même heure, donnée par le
  serveur. Dans la même pièce, on peut choisir « Seulement chez l'hôte » pour éviter l'écho.
- Le propriétaire d'un morceau n'est jamais envoyé aux navigateurs avant la révélation : il n'est
  visible ni dans la console ni dans l'onglet réseau.

## Pouces, titres et statistiques

<img src="docs/readme/doc/pouces-titres.svg" width="100%" alt="Les pouces en l'air et vers le bas sur un morceau, les titres de fin de partie un par un, et les styles de ses morceaux dans Mes stats.">

<details>
<summary><b>Tout le détail</b> : pouces, fin de partie en pages, les dix titres, statistiques</summary>

- **Pouces** : pendant le vote et la révélation, chacun peut mettre un pouce en l'air ou vers le bas
  sur le morceau (« Ce son, t'en penses quoi ? »). Personne ne voit les pouces des autres avant la
  révélation, où s'affichent qui a aimé et qui n'a pas aimé. Un nouveau clic sur le même pouce le retire.
- **Style** : à la révélation, le serveur demande à Deezer le style de l'album (« Rap/Hip Hop »,
  « Metal », « Films/Jeux vidéo »…). Il s'affiche sous l'artiste, et dans le récapitulatif de fin.
  Au-delà de 2 s sans réponse, la révélation part sans.
- **Fin de partie en pages**, avec une transition animée entre chaque (un bandeau rouge balaie l'écran) :
  1. le **podium**, qui passe tout seul à la page suivante une fois dévoilé ;
  2. les **titres**, un par un, chacun avec sa mise en scène (voir plus bas), puis leur récapitulatif.
     « Passer » saute l'annonce, « Revoir l'annonce » la rejoue ;
  3. les **morceaux de chacun**, et « On en refait une ? » : l'hôte relance avec les mêmes joueurs,
     ou tout le monde rentre à l'accueil.

  Des pastilles en haut permettent de revenir à une page. Chaque joueur avance à son rythme.
- **Titres de fin de partie** (réglage du salon « Titres de fin de partie », activé par défaut ;
  désactivé, la page des titres disparaît et aucun titre n'est compté dans les statistiques) :

  | Titre | Pour qui |
  | --- | --- |
  | 🎧 Oreille absolue | Le plus de bonnes réponses |
  | ⚡ L'éclair | Le temps moyen le plus court sur ses bonnes réponses |
  | 💎 Meilleurs goûts | Le plus de pouces en l'air reçus par ses morceaux (moins ceux vers le bas) |
  | 🚽 Goûts de chiotte | Le bilan de pouces le plus bas sur ses morceaux, s'il est négatif |
  | 📖 Livre ouvert | Ses morceaux trouvés par au moins 60 % des autres |
  | 🕵️ Mystère ambulant | Ses morceaux trouvés par 40 % des autres ou moins |
  | 🫠 Amnésique | Le plus de ses propres morceaux pas reconnus |
  | 🙈 À côté de la plaque | Le plus de mauvaises réponses (au moins 3) |
  | 🥰 Bon public / 🧐 Critique impitoyable | Le plus de pouces donnés en l'air / vers le bas (au moins 3) |

  Chaque titre a son animation : ondes sonores pour l'Oreille absolue, flash et éclair qui se
  dessine pour L'éclair, diamant et étincelles, odeur verte et pluie de 💩 pour les Goûts de chiotte,
  livre qui s'ouvre, carte floue qu'une **loupe** rend nette avant de zoomer pour le Mystère
  ambulant, nom qui se brouille pour l'Amnésique, carte qui rate sa place (« RATÉ ») pour À côté de
  la plaque, cœurs et applaudissements, étoiles barrées et tampon « 0/5 » pour le Critique.
  Code : `src/components/game/TitleShow.tsx`.

  Les pouces qu'on met sur ses propres morceaux ne comptent pas. En cas d'égalité, le titre est
  partagé, sauf si plus de la moitié des joueurs l'auraient : il ne distingue alors personne et
  n'est pas décerné. Les règles sont dans `src/lib/titles.ts` (testées dans `titles.test.ts`).
- **Statistiques** : à la fin de chaque partie, le serveur ajoute la partie aux statistiques de
  chaque joueur (une seule fois, même si plusieurs PC voient la fin en même temps). Elles survivent
  aux salons : dans la base locale (table `person_stats` de `data/accounts/qui-ecoute.sqlite`), ou la
  table `person_stats` avec Supabase. Elles
  s'affichent dans **Mon profil**, visibles seulement par soi :
  parties et victoires, part de bonnes réponses, points par partie et record, réponse la plus
  rapide, pouces reçus, titres gagnés, et surtout **les styles de ses morceaux** passés en partie
  (et ceux de tout ce qu'on a entendu). Calcul dans `src/lib/stats.ts` (testé dans `stats.test.ts`).

Avec Supabase : relancer `supabase/schema.sql` (nouvelles tables `ratings` et `person_stats`,
nouvelle colonne `tracks.genre`).
</details>

## Bibliothèques des joueurs

```
data/persons.json            liste des personnes (id, prénom, photo)
data/players/<id>/*.csv      exports de chaque personne (plusieurs fichiers possibles)
public/avatars/<id>.png      photos de profil (sinon photo par défaut)
data/generated/<id>.json     généré : [{ title, artist }], seul fichier lu par le jeu
```

`npm run normalize` relit les CSV et affiche un résumé par joueur : lignes lues, titres gardés,
lignes ignorées et pourquoi. Il tourne tout seul avant `npm run dev` et `npm run build`.

**Exporter ses musiques** : le plus simple est [TuneMyMusic](https://www.tunemymusic.com/fr) (gratuit),
qui exporte les titres likés et les playlists de Spotify, Deezer, Apple Music, YouTube Music… en CSV.
Le jeu a un **tuto pas à pas avec captures** sur la page `/tuto` (lien « Première fois ? » sur
l'accueil, et « Comment exporter mes musiques ? » dans le profil). Ses captures sont dans
`public/tuto/`.

Formats reconnus :
- exports Spotify, Deezer et Apple Music, y compris l'export texte d'Apple Music en UTF-16
  avec tabulations ;
- exports YouTube, où l'artiste est retrouvé dans « Artiste - Titre (Official Video) » ;
- encodages UTF-8, UTF-16 et Windows-1252, avec ou sans BOM ;
- séparateurs `,` `;` ou tabulation ;
- virgules et guillemets dans les titres, lignes entièrement entre guillemets ;
- les colonnes titre et artiste sont repérées par le nom des en-têtes. Les albums, artistes
  favoris, fichiers importés et doublons sont ignorés.

Quand l'export fournit un code ISRC ou un ID Deezer, il est gardé à côté du titre et de l'artiste
pour retrouver le morceau exact sur Deezer. Sinon, le jeu fait une recherche souple : accents,
casse et ponctuation sont ignorés, et le titre **et** l'artiste doivent correspondre.

Ajouter quelqu'un : il crée son profil depuis le jeu et importe ses CSV (voir « Profils »).
On n'ajoute plus de dossier dans `data/players/` : tout ce qui y entre reste dans l'historique git
pour toujours. Pour les anciens joueurs, `npm run migrer-bibliotheques` déplace leurs CSV vers leur
profil (voir « Sauvegarde et migration »). Une personne sans CSV peut choisir ses morceaux à la main dans le salon
(recherche dans le catalogue Deezer).

Tester l'import : `npm run test:import`, qui utilise un faux CSV par format dans `data/fixtures/`.

## Profils

Chacun peut aussi créer son profil depuis le jeu, sans toucher aux fichiers : bouton **Créer mon
profil** en haut de l'accueil.

- **Création** : un prénom et un mot de passe, pas d'e-mail. Le profil apparaît tout de suite dans
  la liste des personnes quand on crée un salon.
- **Mon style** : une couleur de contour pour sa photo (9 au choix), visible partout dans le jeu,
  et une phrase d'accroche de 60 caractères, affichée sous le pseudo dans le salon.
  Avec Supabase : relancer `supabase/schema.sql` (colonnes `accounts.color` et `accounts.tagline`).
- **Profils d'origine** (ceux de `data/persons.json`) : « J'ai déjà un profil », puis choisir un mot
  de passe à la première connexion. Tant que personne ne l'a fait, n'importe qui peut le réclamer.
- **Musiques** : **Ajouter des musiques** (ou glisser des fichiers) avec un ou plusieurs exports CSV,
  dans les mêmes formats que plus haut. Un CSV de quelques titres suffit : ils rejoignent la liste,
  sans doublons, et le résultat dit combien sont nouveaux. Rien n'est remplacé, même avec un nom
  déjà utilisé. Chaque fichier importé peut être **remplacé** par un autre CSV ou **supprimé**.
  Le fichier est converti tout de suite et seul le résultat est gardé : le jeu ne lit toujours
  aucun CSV. Pour un profil d'origine, les imports s'ajoutent aux exports de `data/players/`.
- **Liste** : la page du profil affiche tous les titres, avec une recherche. Elle n'est visible que
  par son propriétaire : les autres ne voient que le nombre de titres, pour ne pas pouvoir tricher.
- **Photo** : JPEG, PNG ou WebP. Le navigateur la recadre en carré et la réduit avant l'envoi.
- **Mes stats** : parties, bonnes réponses, styles de ses morceaux, titres gagnés (voir « Pouces, titres et statistiques »).
- Connecté à un profil, on est présélectionné quand on crée ou rejoint un salon.

Les mots de passe sont chiffrés (scrypt). Les profils sont stockés dans `data/accounts/`, qui n'est
pas versionné : copier ce dossier pour les garder en changeant de PC. Avec Supabase, ils vont dans
les tables `accounts`, `account_files` et `account_avatars`.

## Musique (Deezer, sans compte)

- Recherche via l'API publique Deezer, appelée par le serveur, puisqu'elle n'envoie pas
  d'en-têtes CORS.
- Les liens d'extrait expirent : le jeu garde l'ID Deezer et redemande un lien juste avant de jouer.
- Un morceau introuvable ou sans extrait est remplacé par un autre de la même personne, sans
  que les autres le voient.
- Les correspondances trouvées sont mises en cache, ce qui rend les parties suivantes plus rapides.
- Le filtre `artist:"…"` de la recherche Deezer ne renvoie plus de résultats fiables. Le jeu
  cherche donc `track:"titre" artiste`, puis en texte libre, et vérifie lui-même le titre et l'artiste.

## Supabase (facultatif)

Utile pour un déploiement en ligne. En réseau local, le stockage par fichiers suffit.

1. Créer un projet gratuit sur [supabase.com](https://supabase.com).
2. SQL Editor > New query : coller le contenu de `supabase/schema.sql`, puis Run.
3. Project Settings > API : recopier dans `.env.local` l'URL du projet, la clé publique
   (`anon` / publishable) et la clé secrète (`service_role` / secret). Voir `.env.example`.
   La clé secrète reste sur le serveur : ne la partage jamais.
4. Relancer `npm run dev`. Le jeu utilise Supabase dès que ces clés sont présentes. Les
   navigateurs sont prévenus en temps réel (table `room_signals`), avec une interrogation
   lente du serveur en secours.

## Sauvegarde et migration

<img src="docs/readme/doc/sauvegarde.svg" width="100%" alt="npm run sauvegarde copie data/accounts dans sauvegardes/ avec la date, à recopier ensuite sur une clé USB ou dans le cloud.">

<details>
<summary><b>Tout le détail</b> : sauvegarde, vérifier Supabase, migrer les CSV vers les profils</summary>

- **Sauvegarde** : `npm run sauvegarde` (ou `make sauvegarde`) copie `data/accounts/` (profils, mots de
  passe chiffrés, photos, musiques importées, statistiques) et `data/local-db/` (parties) dans
  `sauvegardes/AAAA-MM-JJ_HHhMM/`, qui n'est pas versionné. `-- --garder 10` ne garde que les 10 plus
  récentes. Une base SQLite (`data/accounts/qui-ecoute.sqlite`) est copiée proprement en un seul
  fichier, même pendant une partie. Copier ensuite
  le dossier ailleurs (clé USB, cloud). Pour restaurer : arrêter le serveur et recopier le contenu
  d'une sauvegarde dans `data/`. `make maj` fait une sauvegarde avant chaque mise à jour.
- **Vérifier Supabase** : `npm run verifier-supabase` compare la base en ligne à `supabase/schema.sql`
  (tables et colonnes) et dit précisément ce qui manque. À lancer après chaque mise à jour qui touche
  le schéma.
- **Migrer les CSV vers les profils** : `npm run migrer-bibliotheques` affiche l'état de chaque joueur
  de `data/players/` sans rien changer. `npm run migrer-bibliotheques -- lenny` importe ses CSV dans son
  profil (il doit l'avoir protégé par un mot de passe). Le script ne supprime rien : vérifier dans
  le jeu, puis `git rm -r data/players/lenny && npm run normalize`. L'historique git garde les
  anciens CSV : le dépôt doit rester privé.
</details>

## Déploiement sur Vercel (plus tard)

Importer le dépôt sur Vercel et ajouter les trois variables Supabase dans les réglages du
projet. Supabase est obligatoire en ligne : le stockage par fichiers ne fonctionne pas en
serverless. Le serveur ne garde aucun état en mémoire entre deux requêtes, et la préparation
des morceaux est découpée en étapes de quelques secondes.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Lance le jeu sur le réseau (`next dev -H 0.0.0.0 -p 4747`) et affiche les adresses |
| `npm run partie` | Build puis serveur de production, plus fluide |
| `npm run simulation` | Partie de test avec de fausses personnes et des bots (port 4848) |
| `npm run test:moteur` | Tests du moteur de partie : vraies parties à trois, sans réseau ni navigateur |
| `npm run normalize` | Régénère `data/generated/` depuis les CSV |
| `npm run test:import` | Teste la lecture des CSV |
| `npm test` | Tests unitaires (points, annonces, normalisation des titres) |
| `npm run pare-feu` | Ouvre le pare-feu Windows (PowerShell administrateur) |
| `npm run typecheck` | Vérifie les types (comme la CI) |
| `make maj` / `mettre-a-jour.cmd` | Met le PC serveur à jour (sauvegarde, `main`, dépendances, build) |
| `npm run sauvegarde` | Copie les profils et les parties dans `sauvegardes/` |
| `npm run verifier-supabase` | Vérifie que la base Supabase a tout le schéma |
| `npm run migrer-bibliotheques` | Déplace les CSV de `data/players/` vers les profils |

## Contribuer

Tout passe par une pull request, vérifiée par la CI (lint, types, lecture des CSV, build). Les PR des
contributeurs vont **obligatoirement vers `dev`**. `main` (branche par défaut) est la version stable :
seuls les relecteurs (Lenny, Hamza, Shaleena) y fusionnent `dev` quand c'est prêt.
Le parcours complet est dans [CONTRIBUTING.md](CONTRIBUTING.md).
Les pistes pour la suite (CI, livraison, code, tests, données) sont dans
[docs/RECOMMANDATIONS.md](docs/RECOMMANDATIONS.md).

## Confidentialité

Le dépôt contient les bibliothèques des joueurs : il doit rester **privé**.
