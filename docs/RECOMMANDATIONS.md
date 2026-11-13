# Recommandations

État des lieux de novembre 2026, après une relecture complète du code et les PR #33 et suivantes. Le projet est
déjà propre : code commenté en français, aucune clé dans le dépôt, CI sur chaque PR, propriétaire jamais
envoyé avant la révélation, stockage sans état (compatible Vercel). Ce qui suit, ce sont les prochaines
marches, rangées par priorité. Chaque point dit **quoi**, **pourquoi**, et **où**.

> Légende : 🔴 à faire vite · 🟠 utile bientôt · 🟢 quand il y a le temps

**Où on en est (13 novembre 2026).** Tous les points 🔴 et 🟠 ont une PR ouverte (case cochée, avec son
numéro), sauf ceux qui se font à la main : publier la CI (il faut le droit `workflow`), relancer le
schéma Supabase et fusionner les PR de Dependabot. Une case cochée devient « fait » quand sa PR est
fusionnée.

## 1. CI

- [ ] 🔴 **Ajouter les tests unitaires à la CI.** `npm test` existe depuis #33 (67 tests une fois toutes les
  PR fusionnées) mais la CI ne le lance pas : aucun token sans le droit `workflow` ne peut modifier
  `.github/workflows/`. Copier [`docs/ci/verifications.yml`](ci/verifications.yml) à la place de
  `.github/workflows/verifications.yml`. Ce fichier ajoute aussi les trois points suivants. **→ Prêt dans [`docs/ci/`](ci/), à publier (voir « Publier la CI » plus bas).**
- [ ] 🔴 **Refuser une PR qui vise `main` par erreur.** La règle « PR vers `dev` » est écrite dans
  CONTRIBUTING, mais rien ne la vérifie (la protection de branches est payante pour un dépôt privé
  d'organisation). Un petit job qui échoue si `base = main` et `head ≠ dev` coûte deux secondes de CI. **→ Prêt dans [`docs/ci/`](ci/), à publier (voir « Publier la CI » plus bas).**
- [ ] 🟠 **Garder le cache de build de Next** (`.next/cache`) entre deux exécutions : le build est la
  partie la plus lente, et le cache l'accélère nettement dès la 2e PR. **→ Prêt dans [`docs/ci/`](ci/), à publier (voir « Publier la CI » plus bas).**
- [ ] 🟠 **Tester sur la version minimale et sur celle qu'on utilise.** `package.json` demande Node ≥ 22.12,
  mais on joue sur Node 24. Une matrice `[22.12, 24]` attrape les surprises dans les deux sens (sur
  22.12, `node:sqlite` n'existe pas sans option : la CI y teste le stockage par fichiers, et SQLite sur 24). Elle double
  les minutes de CI, à garder seulement si le quota gratuit suit. **→ Prêt dans [`docs/ci/`](ci/), à publier (voir « Publier la CI » plus bas).**

**Publier la CI.** Les deux fichiers de [`docs/ci/`](ci/) remplacent `.github/workflows/verifications.yml`
et ajoutent `.github/workflows/version.yml`. Il faut un compte avec le droit `workflow` :
`gh auth refresh -h github.com -s workflow`, puis copier les fichiers dans `.github/workflows/` sur une
branche et ouvrir la PR vers `dev`. Les étapes `npm test` et `test:moteur` ont `--if-present` : la CI
reste verte même si elle est fusionnée avant #33 et #46.

- [ ] 🟢 **Une partie de test automatique chaque nuit** : un job planifié (chaque nuit) qui lance
  `make simulation` et joue une partie avec Playwright (voir la section Tests). Pas sur chaque PR :
  il dépend de Deezer et de LRCLIB, donc il peut échouer pour une raison extérieure.

## 2. Livraison (CD)

Le jeu tourne sur le PC de l'un d'entre nous, la « mise en prod » c'est donc `git pull` + `npm install` +
`npm run partie`. Ce qui aiderait :

- [ ] 🟠 **Une version GitHub à chaque fusion `dev → main`**, avec les notes générées à partir des titres
  des PR (qui sont déjà très parlants). Proposition : [`docs/ci/version.yml`](ci/version.yml). Une version
  datée (`v2026.11.13`) donne aussi un repère : « on joue sur quelle version ? ». **→ Prêt dans [`docs/ci/`](ci/), à publier (voir « Publier la CI » plus haut).**
- [x] 🟠 **`make maj` (et `mettre-a-jour.cmd`)** : `git switch main && git pull && npm ci && npm run build`,
  pour que n'importe qui puisse mettre à jour le PC serveur sans connaître git. **→ #45.**
- [ ] 🟢 **Héberger le jeu sur une machine allumée en permanence** (un petit serveur Linux, ou un vieux PC),
  derrière un tunnel (Cloudflare Tunnel, Tailscale Funnel). Ça règle d'un coup les wifi d'école qui
  isolent les appareils, le pare-feu Windows, et « qui lance le serveur ce soir ? ». Le stockage par
  fichiers suffit tant qu'il n'y a qu'un processus.
- [ ] 🟢 **Vercel + Supabase** si on veut jouer à distance sans machine à nous. Le code est prêt (serveur
  sans état, préparation découpée en étapes). À vérifier avant : le plan gratuit de Vercel peut refuser
  le déploiement d'un dépôt *privé d'organisation*.

## 3. Code

- [x] 🔴 **Bug : « AC/DC » devient « AC ».** `primaryArtist()` (`src/lib/text.ts`) coupe sur `/` pour
  séparer les artistes, donc `primaryArtist("AC/DC") === "AC"` et `artistsMatch("AC/DC", "AC Slater")`
  renvoie `true` (vérifié). Conséquence : une correspondance Deezer peut tomber sur le mauvais artiste,
  et deux morceaux différents peuvent partager une clé. Piste : ne pas couper quand les deux morceaux
  font 3 lettres ou moins (`AC/DC`, `M/M`), ou essayer d'abord la forme compacte entière. Ajouter le cas
  à `text.test.ts`. **→ #42.**
- [x] 🟠 **Stockage local : SQLite intégré à Node.** `file-store.ts` relit et réécrit tout `db.json` à chaque
  opération, sous un verrou global. Un `getState` fait environ 8 lectures complètes, et chaque navigateur
  le demande toutes les secondes. À 6 joueurs, ça fait une cinquantaine de `JSON.parse` du fichier entier
  par seconde, et le fichier grossit avec les salons des dernières 24 h (morceaux, votes, pouces).
  `node:sqlite` est intégré à Node (sans option sur le Node 24 qu'on utilise ; vérifier la version minimale
  et remonter `engines` si besoin) : vraies
  transactions, plus de souci de renommage de fichier sous Windows, et des lectures indexées. L'interface
  `Store` ne change pas, c'est un 3e stockage à côté de `file-store` et `supabase-store`.
  Plus petit pas possible avant ça : lire `db.json` **une seule fois par requête** dans `getState`. **→ #47.**
- [x] 🟠 **Limiter les essais de mot de passe.** `/api/accounts/login` n'a aucune limite, et un mot de passe
  fait 4 caractères minimum. Sans risque en réseau local, mais dès que le jeu est en ligne : par exemple
  10 essais par profil et par IP toutes les 10 minutes (un compteur en base avec Supabase), et 6 caractères
  minimum pour les nouveaux mots de passe. **→ #44.**
- [ ] 🟢 **Avant une mise en ligne : la limite d'essais par adresse IP en plus du profil.** Depuis #44,
  n'importe qui peut bloquer le profil d'un pote pendant 10 minutes en tapant 10 faux mots de passe
  (remarque de Lenny et Shaleena). Entre nous c'est une blague ; en ligne, compter aussi les essais par
  IP (et ne bloquer que l'IP fautive) éviterait ça.
- [x] 🟠 **Routes `GET` seules et `respond()`** : avec `cacheComponents`, Next essaie de pré-générer une route
  `GET` sans segment dynamique. Lire `req.headers` ou `req.url` interrompt ce pré-rendu, et il ne faut pas
  que `respond()` attrape cette interruption (le build l'affiche comme une erreur). La règle : lire les
  en-têtes **avant** `respond()` (comme `/api/network`), ou commencer par `await connection()` (comme
  `/api/persons`). À écrire dans CONTRIBUTING, c'est arrivé une fois dans #35. **→ Règle écrite dans CONTRIBUTING par #45.**
- [x] 🟢 **Normalisation japonaise** : `fold()` enlève les (han)dakuten (`ペルソナ` → `ヘルソナ`), parce que
  NFKD les sépare comme des accents. Sans conséquence aujourd'hui (même règle des deux côtés), mais deux
  titres différents peuvent se confondre. Recomposer en NFC après le retrait des accents latins seulement. **→ #42.**
- [x] 🟢 **Un seul générateur aléatoire à graine** : `hashSeed` + `seededOrder` (game.ts) et le `hash` de
  `lyrics-excerpt.ts` font la même chose. Les sortir dans `src/lib/random.ts`, testé. **→ #43.**
- [ ] 🟢 **Avertir quand LRCLIB ou Deezer sont lents** : aujourd'hui une recherche de paroles ou de style
  qui échoue est silencieuse (c'est voulu : le jeu continue). Un compteur dans les logs du serveur
  (« 3 paroles introuvables sur 12 ») aiderait à voir si un service tombe.

## 4. Tests

Point de départ : `npm test` (lanceur intégré à Node, sans dépendance) avec 67 tests sur les règles pures :
points, annonces, titres, statistiques, paroles, liens, normalisation.

- [x] 🟠 **Tests du moteur de partie** (`game.ts`) avec le stockage par fichiers dans un dossier temporaire
  (`QE_DATA_DIR`) et un **faux Deezer** : un module qui renvoie des morceaux fixes au lieu d'appeler l'API.
  Avec ça, on peut tester sans réseau : créer un salon, rejoindre, lancer, voter, révéler, absent qui
  revient, malus du propriétaire, fin de partie et statistiques comptées une seule fois.
  Le même faux Deezer donnerait une **simulation hors ligne** (`SIM_HORS_LIGNE=1`). **→ #46.**
- [x] 🟠 **Passer `scripts/test-import.ts` sous `node:test`**, pour un seul lanceur et un seul rapport. **→ #46.**
- [ ] 🟢 **Test de bout en bout** avec Playwright sur `make simulation` : créer un salon, laisser les bots
  rejoindre, jouer une manche dans chaque mode, vérifier podium et titres. C'est comme ça qu'ont été prises
  les captures du README (Playwright qui joue contre les bots).
- [ ] 🟢 **Couverture** : `node --test --experimental-test-coverage` donne la couverture sans outil en plus.

## 5. Infra, données, outillage

- [x] 🔴 **Sauvegarder `data/accounts/`** : profils, mots de passe chiffrés, imports, photos et désormais les
  **statistiques** (`stats.json`) ne vivent que sur le PC serveur, hors git. Un `make sauvegarde` qui
  zippe `data/accounts/` (et `data/local-db/` si besoin) avec la date, à copier ailleurs. Ou Supabase,
  qui règle la question. **→ #45** (`npm run sauvegarde`).
- [ ] 🟠 **Relancer `supabase/schema.sql`** après la fusion de #35, #36, #37 et #44 (tables `ratings` et
  `person_stats`, colonnes `tracks.genre`, `accounts.color`, `accounts.tagline`, `accounts.excluded`,
  `accounts.failed_logins`). Le script ne recrée que ce qui manque, et `npm run verifier-supabase` (#45)
  dit exactement ce qui manque en ligne.
- [ ] 🟠 **Dependabot** est configuré dans #33 (PR hebdomadaires vers `dev`). Fusionner ses PR quand la CI est
  verte, et garder les montées majeures de Next/React à la main.
- [x] 🟢 **Les bibliothèques des joueurs dans git** (`data/players/*.csv`) : c'est pratique, mais tout l'historique
  musical de chacun est dans l'historique git pour toujours. Maintenant que les profils importent leurs
  CSV depuis le jeu, on pourrait ne plus y ajouter de nouveaux joueurs, et migrer les anciens vers leur
  profil. Le dépôt doit de toute façon rester **privé**. **→ #45** (`npm run migrer-bibliotheques`, et plus de nouveau dossier dans `data/players/`).

## 6. Idées de jeu (pour plus tard)

- **Mode écran partagé** : une vue « télé » pour l'hôte (grande pochette, votes en direct, sans boutons),
  pendant que les autres votent sur leur téléphone.
- **Manche bonus** : un morceau présent chez *tout le monde*, et il faut deviner chez qui il a été ajouté en
  premier (la date est dans certains exports).
- **Thèmes de partie** : seulement les années 2000, seulement le rap FR… (le style Deezer est déjà là,
  depuis #35).
- **Stats de groupe** : « vos goûts en commun », le duo qui partage le plus de morceaux (Lenny et Shaleena
  ont Orelsan et Twenty One Pilots en commun, Hamza et Lenny Foo Fighters et Queen…).
