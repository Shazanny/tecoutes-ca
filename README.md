<div align="center">

<img src="docs/readme/banniere.svg" width="100%" alt="Qui écoute ça ? Le blind test entre potes : un extrait passe, devine dans la playlist de qui il se trouve.">

<br>

<img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white">
<img alt="React 19" src="https://img.shields.io/badge/React-19-149eca?style=for-the-badge&logo=react&logoColor=white">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=for-the-badge&logo=typescript&logoColor=white">
<img alt="Deezer" src="https://img.shields.io/badge/Extraits-Deezer-a238ff?style=for-the-badge&logo=deezer&logoColor=white">
<img alt="Supabase facultatif" src="https://img.shields.io/badge/Supabase-facultatif-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white">
<a href="#licence"><img alt="Code sous licence MIT" src="https://img.shields.io/badge/Code-MIT-f2f2f4?style=for-the-badge"></a>

**Un blind test entre amis où on ne devine pas le titre : on devine *à qui il est*.**<br>
Le jeu pioche dans vos vraies bibliothèques (Spotify, Deezer, Apple Music, YouTube Music), fait écouter 30 secondes,
et chacun vote : *c'est dans la playlist de qui, ça ?*

[**Lancer une partie**](#lancer-une-partie) · [Importer ses musiques](#bibliothèques-des-joueurs) · [Règles et points](#déroulé-et-points) · [Partie de test](#partie-de-test-simulation) · [Contribuer](CONTRIBUTING.md)

</div>

## 🎧 Une manche

<img src="docs/readme/manche.svg" width="100%" alt="Une manche animée : la pochette floutée au centre, la musique joue, Lenny, Hamza et Shaleena pointent du doigt celui ou celle à qui le morceau appartient selon eux, puis la pochette se défloute et une phrase tombe. Six manches en boucle : Lenny le métallique, Ouais my G, Obvious, Spider-Hamza, Ouais my G, T'écoutes ça !?">

<sub>Ce sont de vrais morceaux de nos bibliothèques. Pour Lenny, la manche dure rarement plus de deux secondes.</sub>

## 🕹️ Comment on joue

1. **Chacun importe ses musiques** : un export CSV de ses titres likés et playlists. Le plus simple, c'est
   [TuneMyMusic](https://www.tunemymusic.com/fr), et le jeu a un tuto pas à pas avec captures (page `/tuto`).
2. **Un PC lance le serveur** (`npm run partie`), les autres rejoignent depuis leur navigateur sur le même wifi.
   Rien à installer chez eux.
3. **Un extrait passe**, ou quelques lignes de paroles avec le titre caché en **mode difficile**. Tout le monde
   vote pour la personne dans la bibliothèque de qui il se trouve.
4. **Points** : une bonne réponse, plus un bonus de rapidité et de difficulté. Malus si tu ne reconnais pas
   ton propre son.
5. **Révélation** façon arcade (PERFECT, WTF ??, MASTERCLASS, T'ÉCOUTES ÇA ?…), classement en direct, puis
   podium et **titres de fin de partie** : Oreille absolue, L'éclair, Meilleurs goûts… et Goûts de chiotte.

<table>
  <tr>
    <td width="50%"><img src="docs/readme/captures/question.webp" alt="Mode difficile : quelques lignes de paroles, le titre caché par des barres rouges, les photos des joueurs pour voter et les pouces en bas"></td>
    <td width="50%"><img src="docs/readme/captures/revelation.webp" alt="Révélation : la pochette, à qui c'était, l'annonce arcade, qui a voté pour qui, et les pouces de chacun"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Mode difficile</b> : les paroles, le titre caché, le son à la révélation</sub></td>
    <td align="center"><sub><b>Révélation</b> : à qui c'était, qui a voté pour qui, les pouces</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/readme/captures/podium.webp" alt="Podium de fin de partie et titres : Oreille absolue, Meilleurs goûts, Goûts de chiotte…"></td>
    <td width="50%"><img src="docs/readme/captures/stats.webp" alt="Mon profil : statistiques cumulées, styles de mes morceaux en barres, titres gagnés"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Podium</b> et titres de fin de partie</sub></td>
    <td align="center"><sub><b>Mes stats</b> : les styles de tes morceaux, partie après partie</sub></td>
  </tr>
</table>

<sub>Captures prises pendant une partie de test (<code>make simulation</code>), avec les fausses personnes et leurs bots.</sub>

## ✨ Ce qu'il y a dedans

| | |
| --- | --- |
| 🎵 **Trois modes** | Classique (extrait de 30 s), difficile (les paroles) ou pochette floue (elle se précise au fil du chrono) ; dans les deux derniers, le son passe à la révélation |
| 🕹️ **Ambiance arcade** | Compte à rebours 3, 2, 1, GO!, annonces selon les votes, classement qui bouge, podium |
| 👍 **Pouces et titres** | J'aime / j'aime pas sur chaque son, titres de fin de partie calculés sur la partie |
| 📊 **Stats d'écoute** | Parties, bonnes réponses, styles de tes morceaux (Deezer), titres gagnés |
| 🙋 **Profils** | Photo, couleur de contour, phrase d'accroche, stats, rangés en fenêtres |
| 💿 **Bibliothèque** | Page à part : pochettes, styles, filtres (style, artiste, provenance), ajout d'un son par lien ou d'un CSV |
| 🎚️ **Styles de partie** | « Que du rap », « rock et metal »… d'après les styles des morceaux des joueurs, analysés en avance dans le salon |
| 🕘 **Historique** | Les 50 dernières parties de chacun : podium, morceaux, chez qui, qui a trouvé, artistes les plus tirés chez soi |
| 📶 **Réseau local** | Un PC serveur, `quiecoute.local` sur le wifi, aucun compte ni clé d'API |
| ☁️ **En ligne** | Supabase en option (temps réel), pensé pour Vercel (serveur sans état) |
| 🤖 **Partie de test** | `make simulation` : de fausses personnes et des bots qui votent, sans toucher aux vraies données |

## 🧰 Les technos

<img src="docs/readme/technos.svg" width="100%" alt="Les technos du jeu : Next.js 16 pour le site et l'API, React 19 pour l'interface, TypeScript en mode strict, Tailwind 4 pour le style, Node.js 22 ou plus pour le serveur, SQLite pour la base locale, Supabase en ligne en option, Deezer pour les extraits, Lucide pour les icônes et ESLint 9 pour la relecture.">

## 🚀 Démarrage rapide

```bash
git clone https://github.com/Shazanny/tecoutes-ca.git && cd tecoutes-ca
npm install
npm run partie        # puis http://localhost:4747, les autres : http://quiecoute.local:4747
```

Node 22.13 ou plus récent. Le détail (pare-feu Windows, réseau d'école, Supabase…) est plus bas.

## 👥 L'équipe

<img src="docs/readme/logo/shazanny-anime.svg" width="100%" alt="Shazanny : SHA de Shaleena, ZA de Hamza et NNY de Lenny se détachent des prénoms et se rejoignent, puis un S en trois couleurs se dessine.">

**Shazanny**, l'orga, c'est nous trois : **SHA**leena, ham**ZA** et le**NNY**. Le S du logo est en trois
morceaux, un par personne ([`docs/readme/logo/`](docs/readme/logo/)).

<img src="docs/readme/equipe.svg" width="100%" alt="Lenny, Hamza et Shaleena, chacun avec un casque, qui battent la mesure. Lenny : metal et rock alternatif, Twenty One Pilots et Marilyn Manson. Hamza : rap et pop, Tyler, The Creator et Kendrick Lamar. Shaleena : rap FR, indie et électro, Orelsan et Cavetown.">

<sub>Styles et artistes comptés dans nos propres CSV (<code>data/players/</code>). Images générées par
<a href="docs/readme/generer_svg.py"><code>generer_svg.py</code></a> et <a href="docs/readme/generer_doc.py"><code>generer_doc.py</code></a>
(dans <code>docs/readme/</code>) : polices Bungee et Fredoka (OFL), icônes Lucide (ISC) et Simple Icons (CC0),
pochettes via Deezer. Détail et licences : <a href="docs/readme/CREDITS.md"><code>CREDITS.md</code></a>.</sub>

---

# 📖 Documentation

<table>
  <tr>
    <td align="center" width="20%"><a href="#installer-le-jeu"><img src="docs/readme/doc/icones/installer.svg" width="72" alt=""><br><b>Installer</b></a><br><sub>Node, Git, npm install</sub></td>
    <td align="center" width="20%"><a href="#lancer-une-partie"><img src="docs/readme/doc/icones/lancer.svg" width="72" alt=""><br><b>Lancer</b></a><br><sub>npm run partie</sub></td>
    <td align="center" width="20%"><a href="#partie-de-test-simulation"><img src="docs/readme/doc/icones/simulation.svg" width="72" alt=""><br><b>Partie de test</b></a><br><sub>toi contre des bots</sub></td>
    <td align="center" width="20%"><a href="#mode-difficile--les-paroles"><img src="docs/readme/doc/icones/paroles.svg" width="72" alt=""><br><b>Mode difficile</b></a><br><sub>les paroles</sub></td>
    <td align="center" width="20%"><a href="#réseau--si-les-autres-narrivent-pas-à-se-connecter"><img src="docs/readme/doc/icones/reseau.svg" width="72" alt=""><br><b>Réseau</b></a><br><sub>pare-feu, wifi</sub></td>
  </tr>
  <tr>
    <td align="center" width="20%"><a href="#déroulé-et-points"><img src="docs/readme/doc/icones/deroule.svg" width="72" alt=""><br><b>Règles</b></a><br><sub>manches, points, annonces</sub></td>
    <td align="center" width="20%"><a href="#pouces-titres-et-statistiques"><img src="docs/readme/doc/icones/pouces.svg" width="72" alt=""><br><b>Pouces et titres</b></a><br><sub>fin de partie, stats</sub></td>
    <td align="center" width="20%"><a href="#bibliothèques-des-joueurs"><img src="docs/readme/doc/icones/bibliotheques.svg" width="72" alt=""><br><b>Bibliothèques</b></a><br><sub>CSV et formats</sub></td>
    <td align="center" width="20%"><a href="#profils"><img src="docs/readme/doc/icones/profils.svg" width="72" alt=""><br><b>Profils</b></a><br><sub>photo, musiques</sub></td>
    <td align="center" width="20%"><a href="#musique-deezer-sans-compte"><img src="docs/readme/doc/icones/musique.svg" width="72" alt=""><br><b>Musique</b></a><br><sub>extraits Deezer</sub></td>
  </tr>
  <tr>
    <td align="center" width="20%"><a href="#supabase-facultatif"><img src="docs/readme/doc/icones/en-ligne.svg" width="72" alt=""><br><b>En ligne</b></a><br><sub>Supabase, Vercel</sub></td>
    <td align="center" width="20%"><a href="#sauvegarde-et-migration"><img src="docs/readme/doc/icones/sauvegarde.svg" width="72" alt=""><br><b>Sauvegarde</b></a><br><sub>profils, migration</sub></td>
    <td align="center" width="20%"><a href="#commandes"><img src="docs/readme/doc/icones/commandes.svg" width="72" alt=""><br><b>Commandes</b></a><br><sub>tout ce qu'on lance</sub></td>
    <td align="center" width="20%"><a href="#contribuer"><img src="docs/readme/doc/icones/contribuer.svg" width="72" alt=""><br><b>Contribuer</b></a><br><sub>PR vers dev</sub></td>
    <td align="center" width="20%"><a href="#confidentialité"><img src="docs/readme/doc/icones/confidentialite.svg" width="72" alt=""><br><b>Confidentialité</b></a><br><sub>dépôt privé</sub></td>
  </tr>
</table>

## Installer le jeu

<img src="docs/readme/doc/installer-etapes.svg" width="100%" alt="Trois étapes : Node.js 22.13 ou plus, Git avec l'accès à l'orga Shazanny, puis git clone et npm install.">

<details>
<summary><b>Tout le détail</b> : prérequis, première installation, mise à jour</summary>

Seul le PC qui fait tourner le serveur a besoin d'installer le jeu. Les autres joueurs n'ont besoin
que d'un navigateur, connecté au même réseau.

### Ce qu'il faut

- **Node.js 22.13 ou plus récent** (24 conseillé). Pour vérifier : `node -v`.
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
</details>

**Le plus simple pour le PC serveur** : `make maj`, ou un double-clic sur `mettre-a-jour.cmd` sous
Windows. Il vérifie que le jeu est arrêté, sauvegarde les profils (voir plus bas) et s'arrête si la
sauvegarde échoue, puis passe sur `main` (la version stable), récupère la dernière version, réinstalle
les dépendances et construit le jeu. Ensuite, `lancer.cmd` ou `make`.

## Lancer une partie

<img src="docs/readme/doc/terminal.svg" width="100%" alt="Un terminal lance npm run partie et affiche les adresses à donner aux autres : localhost:4747, quiecoute.local:4747 et l'adresse IP.">

<details>
<summary><b>Tout le détail</b> : créer et rejoindre un salon, joueur absent, raccourcis Windows et make</summary>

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
</details>

## Partie de test (simulation)

<img src="docs/readme/doc/simulation-bots.svg" width="100%" alt="Toi et cinq bots (Alice pop, Bastien rock, Chloé rap, Dylan électro, Emma R&B) qui se disent prêts puis votent.">

<details>
<summary><b>Tout le détail</b> : fausses personnes, bots, données à part, options</summary>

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
</details>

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
- **Seulement des morceaux avec paroles** : au tirage, un morceau sans paroles (instrumental, OST,
  titre trop rare pour LRCLIB) est écarté et remplacé par un autre de la même personne, comme un
  morceau introuvable sur Deezer. Un morceau choisi à la main sans paroles est écarté aussi, et
  l'écran le dit. Si LRCLIB ne répond pas (au tirage ou en pleine partie), les morceaux sont gardés :
  l'extrait passe pendant le vote pour ceux-là (sans repartir de zéro à la révélation), et l'écran le
  signale.
- Les points, le chrono et les annonces ne changent pas.
- Le code : `src/lib/lyrics.ts` (LRCLIB), `src/lib/lyrics-excerpt.ts` (choix des lignes et
  masquage, testé dans `lyrics-excerpt.test.ts`), `src/components/game/Lyrics.tsx` (affichage).
</details>

## Mode pochette : la pochette floue

À choisir dans les réglages du salon (« Pochette floue »). Pendant le vote, pas de son : la pochette
de l'album s'affiche, très floue, et **se précise en trois étapes** (au début, au tiers et aux deux
tiers du chrono ; toutes les 10 s sans limite de temps). Il faut reconnaître l'album, puis deviner à
qui il est. À la révélation, la pochette devient nette et l'extrait part, en même temps sur tous les PC.

<details>
<summary><b>Tout le détail</b> : anti-triche, morceaux sans pochette, un album par partie</summary>

- **Anti-triche** : le serveur n'envoie qu'une vignette minuscule (6, puis 12, puis 24 pixels de
  côté), que le navigateur agrandit et floute. Ouverte à part, elle reste une tache de couleur.
  C'est le serveur qui choisit l'étape d'après l'heure : impossible d'avoir la version nette en
  avance. L'adresse Deezer de la pochette (qui contient l'identifiant de l'album) et le lien de
  l'extrait ne partent qu'à la révélation.
- **Seulement des albums avec une pochette** : au tirage, un morceau sans pochette est remplacé par
  un autre de la même personne.
- **Jamais deux fois le même album** dans une partie (même image, ou même album du même artiste) :
  une fois la pochette reconnue, la seconde serait donnée. Le morceau est remplacé par un autre de la
  même personne ; un morceau choisi à la main écarté pour ça est signalé dans les notes.
- **Une requête chez Deezer par vignette**, pas une par PC : le serveur garde les vignettes déjà
  téléchargées (par pochette et par taille).
- Les points, le chrono et les annonces ne changent pas.
- Le code : `src/lib/cover-blur.ts` (étapes, testé dans `cover-blur.test.ts`), `src/lib/cover-fetch.ts`
  (vignette téléchargée par le serveur, testée dans `tests/pochettes.test.ts`),
  `src/components/game/BlurredCover.tsx` (affichage), route `/api/rooms/[code]/cover`.
</details>

## Styles de partie : que du rap, rock et metal…

À choisir dans les réglages du salon (« Styles de la partie »), avec n'importe quel mode. Sans choix,
tous les styles passent. Avec un ou plusieurs styles cochés, seuls les morceaux de ces styles sont
tirés : une partie « que du rap », une autre « rock et metal ». Les styles sont classés d'après les
morceaux des personnes présentes, avec la part de chacun dans leurs bibliothèques (titres déjà
analysés sur la page Bibliothèque, ou à défaut leurs morceaux passés en partie).

<details>
<summary><b>Tout le détail</b> : familles de styles, morceaux écartés, temps de tirage</summary>

- **Dix familles** (`src/lib/styles.ts`) : Rap / Hip-hop, R&B / Soul / Funk, Pop, Rock, Metal,
  Électro / Dance, Chanson / Variété, Monde (reggae, afro, latino), Jazz / Blues / Country, BO /
  jeux / classique.
- **D'où viennent les styles** :
  - **MusicBrainz d'abord** ([musicbrainz.org](https://musicbrainz.org), base musicale libre, sans
    clé) : les styles d'un **artiste**, votés par ses utilisateurs. Marilyn Manson y est « industrial
    rock » ×11, « industrial metal » ×10, « alternative metal » ×10 : Metal et Rock. Chaque style
    vote pour sa famille avec ses voix ; on garde les familles qui ont plus de la moitié des voix de
    la première, et pour un artiste bien renseigné, les styles à un seul vote ne comptent pas.
    Une requête par artiste (toutes les 1,5 s au plus, MusicBrainz refuse sinon), gardée dans le
    cache (`src/lib/artist-styles.ts`).
  - **Deezer en secours**, quand MusicBrainz ne connaît pas l'artiste ou ne répond pas : le style de
    l'**album**, choisi par la maison de disques. Moins fiable : chez Deezer, un album de Manson est
    « Pop », Billie Eilish et Twenty One Pilots sont « Alternative ».
  - **Rangement par mots-clés, le dernier mot décide**, comme en anglais : « indie pop » est de la
    pop, « pop rap » du rap, « alternative metal » du metal. « Musique asiatique » (Deezer) va en Pop :
    c'est surtout de la K-pop et de la J-pop.
- **Tirage** : un morceau d'un autre style est remplacé par un autre de la même personne, comme un
  morceau introuvable. Quelqu'un qui n'a aucun morceau du style joue seulement pour deviner, et
  c'est dit dans les notes. Un morceau choisi à la main hors style est écarté et signalé.
- **Temps** : chercher le style coûte des appels à MusicBrainz et Deezer. Pour que le tirage reste rapide :
  - **analyse en avance dans le salon** : dès qu'un style est coché, le navigateur de l'hôte fait
    chercher le style de chaque artiste des personnes présentes sur MusicBrainz (et, pour ceux qu'il
    ne connaît pas, de 2 de leurs titres sur Deezer), avec une barre de progression
    (route `/api/rooms/[code]/warm`, `src/lib/style-warmup.ts`). On peut lancer sans attendre la fin ;
  - **déduction par artiste** : un artiste dont 2 titres connus sont hors style n'est plus cherché au
    tirage (le style d'un artiste vaut pour tout le salon) ;
  - **cache** : styles gardés par titre et par album (plusieurs titres d'un album = un seul appel),
    partagés avec la page Bibliothèque (« Tout analyser ») et les parties suivantes.
  Au-delà de 150 morceaux hors style cherchés sur Deezer chez une personne, on arrête chez elle.
- **Confidentialité** : les pourcentages proposés sont des totaux pour tout le salon, jamais qui a quoi.
- **Révélation et stats** : le style affiché sous l'artiste est sa famille MusicBrainz (« Metal »),
  sinon le style de l'album. Dans « Mes stats », les styles sont regroupés par famille, anciennes
  parties comprises.
- Le code : `src/lib/styles.ts` (familles, testé dans `styles.test.ts`), `src/lib/artist-styles.ts`
  (MusicBrainz), `src/lib/track-info.ts`
  (cache des styles), `src/lib/style-options.ts` (styles proposés), tirage dans `src/lib/game.ts`
  (testé dans `tests/moteur.test.ts`).
</details>

## Réseau : si les autres n'arrivent pas à se connecter

<img src="docs/readme/doc/reseau-local.svg" width="100%" alt="Le PC serveur et les téléphones des joueurs sur le même wifi, qui ouvrent quiecoute.local:4747.">

<details>
<summary><b>Tout le détail</b> : pare-feu Windows, quiecoute.local, wifi d'école, changer de port</summary>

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
</details>

## Déroulé et points

<img src="docs/readme/doc/deroule-manche.svg" width="100%" alt="Les cinq temps d'une manche : annonce, vote, révélation, classement, podium.">

<img src="docs/readme/doc/points.svg" width="100%" alt="Bonne réponse +50, difficulté jusqu'à +50, rapidité jusqu'à +50, malus de −50 pour le propriétaire qui ne vote pas pour lui.">

<img src="docs/readme/doc/annonces.svg" width="100%" alt="Les neuf annonces arcade, de la plus rare (WTF ??, 0,4 %) à la plus courante (OBVIOUS, 32 %).">

<details>
<summary><b>Tout le détail</b> : tirage, chrono, points, malus, annonces, son</summary>

- **Tirage équilibré par artiste** : dans la bibliothèque de chacun, un artiste avec beaucoup de
  titres likés ne rafle plus la mise. Sa chance grandit comme la racine de son nombre de titres
  (142 titres d'un artiste sur 1 520 : 1 partie sur 7 au lieu de 2 sur 5), et on ne tire pas deux
  fois le même artiste chez une personne tant qu'il en reste d'autres (`balancedOrder` dans
  `src/lib/random.ts`).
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
</details>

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

  **Selon le mode**, les titres liés à l'écoute changent de nom et d'animation (mêmes règles) :

  | Classique | Paroles | Pochette floue |
  | --- | --- | --- |
  | 🎧 Oreille absolue | 🎤 Roi du karaoké (les paroles se colorent mot à mot) | 👁️ Œil de lynx (la pochette devient nette sous un viseur) |
  | ⚡ L'éclair | 📜 Lecture rapide (des lignes de paroles défilent) | 📸 Coup d'œil (flash, « CLIC ! », polaroïd) |
  | 🙈 À côté de la plaque | 🥣 Chanteur en yaourt (bulles de charabia) | 👓 Myope (flou jusqu'à ce que les lunettes tombent) |
  | 🫠 Amnésique | 🕳️ Trou de mémoire (les mots tombent dans un trou) | 🎁 Pochette surprise (un disque jaillit du paquet) |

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

<img src="docs/readme/doc/import-bibliotheque.svg" width="100%" alt="De Spotify, Deezer, Apple Music ou YouTube Music à un CSV exporté avec TuneMyMusic, puis au profil et au jeu.">

<details>
<summary><b>Tout le détail</b> : fichiers, formats reconnus, ajouter quelqu'un</summary>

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
</details>

## Profils

<img src="docs/readme/doc/profil-carte.svg" width="100%" alt="Une carte de profil (photo au contour de couleur, phrase d'accroche, nombre de titres, liste privée) et la zone où glisser ses CSV.">

<details>
<summary><b>Tout le détail</b> : création, profils d'origine, musiques, photo, mots de passe</summary>

Chacun peut aussi créer son profil depuis le jeu, sans toucher aux fichiers : bouton **Créer mon
profil** en haut de l'accueil.

- **Création** : un prénom et un mot de passe (6 caractères minimum), pas d'e-mail. Le profil apparaît tout de suite dans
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
- **Page du profil** (`/profil`) : rangée en fenêtres, identité et photo, apparence, aperçu de la
  bibliothèque (titres, artistes, artistes les plus présents), stats, compte (déconnexion, suppression).
- **Page Bibliothèque** (`/bibliotheque`, onglet à côté de « Profil ») : tous les titres avec leur
  **pochette** et leur album (Deezer), et leur **style** (celui de l'artiste sur MusicBrainz, sinon
  celui de l'album sur Deezer, voir « Styles de partie »), en grille ou en liste. Recherche (titre, artiste,
  album), tri (ordre d'ajout, derniers ajoutés, titre, artiste) et filtres par **style**, par
  **artiste** (ou clic sur un nom d'artiste) et par **provenance** (bibliothèque d'origine, chaque
  CSV, ajouts à la main). Les titres affichés sont cherchés sur Deezer au fur et à mesure ;
  **Tout analyser** passe toute la bibliothèque (page ouverte). Le résultat est gardé dans le cache
  Deezer, celui des parties : un titre analysé est trouvé tout de suite au tirage. Les titres
  « Introuvables sur Deezer » ne passeront jamais en partie. Avec Supabase : relancer
  `supabase/schema.sql` (colonne `deezer_cache.genres`).
  La bibliothèque n'est visible que par son propriétaire : les autres ne voient que le nombre de
  titres, pour ne pas pouvoir tricher.
- **Exclure un artiste de ses parties** : choisir l'artiste sur la page Bibliothèque, puis
  **Exclure de mes parties**. Ses titres restent dans la bibliothèque (grisés), mais ne sont plus
  jamais tirés chez soi ; on reste propriétaire s'ils sortent chez quelqu'un d'autre. La liste des
  exclus est en haut de la page, un clic les remet. Avec Supabase : relancer `supabase/schema.sql`
  (colonne `accounts.excluded_artists`).
- **Historique** (`/historique`, troisième onglet) : les 50 dernières parties terminées, avec le
  podium, chaque morceau (chez qui il était, qui l'a trouvé), et en résumé les artistes tirés chez
  soi le plus souvent. Les parties sont enregistrées à la fin (`data/accounts/games.json`, la table
  `games` de SQLite ou de Supabase) ; celles d'avant la mise en place n'y sont pas. Avec Supabase :
  relancer `supabase/schema.sql` (table `games`).
- **Ajouter des musiques** : bouton en haut de la page Bibliothèque (ou lien depuis le profil), avec
  deux onglets : « Un titre ou un lien » et « Un fichier CSV ».
- **Ajouter un ou deux sons** sans réexporter tout un CSV : coller un lien de morceau **Deezer,
  Spotify, YouTube (Music) ou Apple Music**, ou écrire un titre et un artiste. Le jeu propose les
  morceaux Deezer correspondants (un seul par morceau, « Déjà là » s'il est dans ta liste) : on
  clique sur le bon. Les ajouts vont dans un fichier « Ajouts à la main » (10 par clic, 500 au total).
  Un lien Deezer donne le morceau exact ; pour Spotify, YouTube et Apple Music, le jeu lit le titre
  (et l'artiste quand le service le donne) puis cherche sur Deezer, sans clé d'API.
- **Retirer un titre** : la poubelle sur chaque titre de la page Bibliothèque. Un titre d'un
  fichier importé est supprimé de ce fichier ; un titre de la bibliothèque d'origine
  (`data/players/`) est masqué, et **Tout remettre** le fait revenir. Un titre retiré n'est plus
  tiré en partie, et ne fait plus de toi un propriétaire. Avec Supabase : relancer
  `supabase/schema.sql` (colonne `accounts.excluded`).
- **Photo** : JPEG, PNG ou WebP. Le navigateur la recadre en carré et la réduit avant l'envoi.
- **Mes stats** : parties, bonnes réponses, styles de ses morceaux, titres gagnés (voir « Pouces, titres et statistiques »).
- Connecté à un profil, on est présélectionné quand on crée ou rejoint un salon.

Les mots de passe sont chiffrés (scrypt). Au-delà de 10 essais de mot de passe en 10 minutes sur un
même profil, il refuse toute connexion le temps que la fenêtre se vide (`src/lib/login-throttle.ts`) :
de quoi décourager quelqu'un qui essaierait de deviner, sans gêner une faute de frappe. Chaque essai
est compté avant la vérification, en une seule opération du stockage : envoyer des essais en même
temps ne permet pas de passer à travers. Une connexion réussie remet le compteur à zéro. Les heures
sont gardées sur le profil (`failed_logins`), pas en mémoire : ça marche aussi en ligne.
Avec Supabase : relancer `supabase/schema.sql` (colonne `accounts.failed_logins` et fonction
`record_login_attempt`). Les profils sont stockés dans `data/accounts/`, qui n'est
pas versionné : copier ce dossier pour les garder en changeant de PC. Avec Supabase, ils vont dans
les tables `accounts`, `account_files` et `account_avatars`.
</details>

## Musique (Deezer, sans compte)

<details>
<summary><b>Tout le détail</b> : comment le jeu trouve et joue les extraits</summary>

- Recherche via l'API publique Deezer, appelée par le serveur, puisqu'elle n'envoie pas
  d'en-têtes CORS.
- Les liens d'extrait expirent : le jeu garde l'ID Deezer et redemande un lien juste avant de jouer.
- Un morceau introuvable ou sans extrait est remplacé par un autre de la même personne, sans
  que les autres le voient.
- Les correspondances trouvées sont mises en cache, ce qui rend les parties suivantes plus rapides.
- Le filtre `artist:"…"` de la recherche Deezer ne renvoie plus de résultats fiables. Le jeu
  cherche donc `track:"titre" artiste`, puis en texte libre, et vérifie lui-même le titre et l'artiste.
</details>

## Supabase (facultatif)

<details>
<summary><b>Tout le détail</b> : les quatre étapes pour jouer en ligne</summary>

Utile pour un déploiement en ligne. En réseau local, le stockage par fichiers suffit.

1. Créer un projet gratuit sur [supabase.com](https://supabase.com).
2. SQL Editor > New query : coller le contenu de `supabase/schema.sql`, puis Run.
3. Project Settings > API : recopier dans `.env.local` l'URL du projet, la clé publique
   (`anon` / publishable) et la clé secrète (`service_role` / secret). Voir `.env.example`.
   La clé secrète reste sur le serveur : ne la partage jamais.
4. Relancer `npm run dev`. Le jeu utilise Supabase dès que ces clés sont présentes. Les
   navigateurs sont prévenus en temps réel (table `room_signals`), avec une interrogation
   lente du serveur en secours.
</details>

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

Tout passe par une pull request, vérifiée par la CI (lint, types, tests unitaires, tests du moteur, lecture des CSV et build, sur Node 22.13 et 24 ; une PR vers `main` qui ne vient pas de `dev` est refusée). Les PR des
contributeurs vont **obligatoirement vers `dev`**. `main` (branche par défaut) est la version stable :
seuls les relecteurs (Lenny, Hamza, Shaleena) y fusionnent `dev` quand c'est prêt.
Le parcours complet est dans [CONTRIBUTING.md](CONTRIBUTING.md).
Les pistes pour la suite (CI, livraison, code, tests, données) sont dans
[docs/RECOMMANDATIONS.md](docs/RECOMMANDATIONS.md).

## Confidentialité

Le dépôt contient les bibliothèques des joueurs : il doit rester **privé**.

## Licence

Le **code** est sous licence [MIT](LICENSE) : chacun peut le reprendre, le modifier et le partager, à
condition de garder la mention de licence.

Ne sont **pas** couverts par cette licence, et restent à leurs propriétaires :

- les bibliothèques des joueurs (`data/players/`) et la liste des joueurs (`data/persons.json`) : ce sont
  des données personnelles ;
- les photos des joueurs (`public/avatars/`) ;
- le **logo Shazanny** (`docs/readme/logo/`), qui reste l'identité de l'orga ;
- les images du README (le reste de `docs/readme/` : SVG, captures), qui contiennent nos photos, des
  pochettes d'album appartenant à leurs ayants droit et des icônes sous leur propre licence (voir
  [`docs/readme/CREDITS.md`](docs/readme/CREDITS.md)). Les scripts qui les génèrent (`generer_svg.py`,
  `generer_doc.py`) sont du code, donc sous MIT ;
- les extraits, pochettes et paroles affichés pendant le jeu, qui viennent de Deezer et LRCLIB et ne
  sont pas dans le dépôt ;
- les logos des technos et des plateformes (Simple Icons, CC0), qui restent des marques de leurs
  propriétaires.
