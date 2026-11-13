# Contribuer

Tout passe par une pull request : personne ne pousse directement sur `dev` ni sur `main`.
GitHub ne l'empêche pas (protéger les branches d'un dépôt privé d'organisation demande un plan payant) :
c'est une règle entre nous.

Pour installer le projet (Node 22.13 ou plus récent, Git, accès au dépôt), voir « Installer le jeu »
dans le README.

> **Important : les PR des contributeurs vont obligatoirement vers `dev`.** `main` est la branche
> par défaut du dépôt, mais elle ne reçoit que les fusions `dev` → `main` faites par les relecteurs.
> Au moment d'ouvrir une PR, changer la cible « base » de `main` à `dev`
> (`gh pr create --base dev`). Une PR ouverte vers `main` par erreur sera redirigée vers `dev`.

## Les branches

- **`dev`** : le développement. Toutes les PR de fonctionnalités et de corrections arrivent ici.
- **`main`** (branche par défaut) : la version stable, celle qu'on lance pour jouer. Seuls les
  relecteurs la mettent à jour, par une PR `dev` → `main`, quand dev est testée et prête.

## Qui fait quoi

- **Relecteurs** (équipe `relecteurs` : Lenny, Hamza, Shaleena) : droit d'écriture sur le dépôt.
  Ils créent leurs branches ici, relisent, acceptent et fusionnent les PR.
- **Nouveaux membres** de l'organisation : lecture seule. Ils proposent leurs changements par une
  PR depuis leur copie du dépôt (fork), sans pouvoir fusionner. Voir plus bas.

## Le parcours d'un changement

1. **Partir de `dev` à jour**

   ```bash
   git fetch origin
   git switch dev
   git pull
   git switch -c feat/podium-anime
   ```

   Noms de branche : `feat/…` (nouveauté), `fix/…` (correction), `chore/…` (outils, config),
   `docs/…` (README, guides).

2. **Coder, puis vérifier en local**, comme le fera la CI :

   ```bash
   npm run lint
   npm run typecheck
   npm test              # tests unitaires (points, annonces, titres…)
   npm run test:moteur   # parties complètes, sans réseau (faux Deezer)
   npm run test:import
   npm run build
   ```

   Les tests unitaires sont des fichiers `*.test.ts` à côté du code qu'ils testent (`src/lib/scoring.test.ts`…).
   Ils utilisent le lanceur de tests intégré à Node (`node:test`) via `tsx` : aucune dépendance en plus.
   Une règle de calcul qui change (points, annonces…) change avec son test.

   Et tester pour de vrai : le plus simple est `make simulation` (ou `npm run simulation`), une
   partie complète contre des bots, avec des données à part et des morceaux
   tirés sur Deezer. Rien ne touche aux vraies parties, aux profils ni aux bibliothèques des joueurs
   (voir « Partie de test » dans le README). Pour tester avec les vraies personnes sans toucher aux
   vraies parties, `QE_DATA_DIR` dans `.env.local` peut pointer vers une copie de `data/`.

   Si le changement touche le déroulé d'une partie (`src/lib/game.ts`), lancer aussi
   `npm run test:moteur` : des parties complètes à trois, jouées en une seconde avec une horloge
   simulée, le stockage par fichiers dans un dossier temporaire et un faux Deezer. Un nouveau
   comportement du moteur s'accompagne d'un test dans `tests/moteur.test.ts`.

3. **Commits courts, en français**, au présent : « Ajoute le malus du propriétaire »,
   « Corrige le chrono après un changement de vote ».

4. **Pousser et ouvrir la PR**

   ```bash
   git push -u origin feat/podium-anime
   gh pr create --base dev
   ```

   La PR doit viser `dev`, pas `main` (proposée par défaut). Le modèle se remplit tout seul : quoi, pourquoi,
   comment tester, et une liste à cocher.

5. **Relecture** : les deux autres relecteurs sont ajoutés automatiquement à l'ouverture de la PR
   (workflow `.github/workflows/relecteurs.yml`, à mettre à jour si un relecteur arrive). C'est un
   projet entre amis : un relecteur peut fusionner sa propre PR sans attendre les autres, du moment
   que la CI (« Vérifications ») est verte. Pour un gros changement, mieux vaut quand même prévenir.
   Les PR des nouveaux membres, elles, sont toujours relues par un relecteur.

6. **Fusion** en « Squash and merge » : un seul commit par PR sur `dev`, avec le titre de la PR
   (`gh pr merge --squash --delete-branch`). Pas de « Create a merge commit » vers `dev` : il est
   réservé à la mise en production. GitHub ne supprime plus les branches tout seul : `--delete-branch`
   (ou le bouton « Delete branch » après la fusion) s'en charge.

7. **Mise en production** (relecteurs seulement) : quand `dev` est prête, ouvrir une PR `dev` → `main`
   et la fusionner en « Create a merge commit » pour garder l'historique, **sans supprimer `dev`** :

   ```bash
   gh pr create --base main --head dev --title "Version du …"
   gh pr merge --merge
   ```

   Puis relancer le serveur depuis `main` : `git switch main && git pull && npm install`.

## Nouveaux membres : proposer une PR depuis un fork

1. Sur GitHub, bouton **Fork** du dépôt `Shazanny/tecoutes-ca` (la copie reste privée).
2. Cloner sa copie et la relier au dépôt d'origine :

   ```bash
   gh repo clone <ton-pseudo>/tecoutes-ca
   cd tecoutes-ca
   git switch -c feat/mon-idee origin/dev
   ```

3. Coder, vérifier (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:import`, `npm run build`),
   puis pousser sur sa copie : `git push -u origin feat/mon-idee`.
4. Ouvrir la PR vers `Shazanny/tecoutes-ca`, branche `dev` :
   `gh pr create --repo Shazanny/tecoutes-ca --base dev`.
5. Un relecteur la relit, demande des changements si besoin, puis la fusionne.

## Règles du projet

- Le dépôt reste **privé** : il contient les bibliothèques musicales des joueurs.
- Jamais de clé secrète dans le code ni dans une PR : elles vont dans `.env.local`, qui n'est pas versionné.
- `data/accounts/` (la base `qui-ecoute.sqlite` : profils, mots de passe chiffrés, parties) et
  `data/local-db/` (anciennes parties en JSON) restent sur le PC qui fait tourner le serveur.
- Le propriétaire d'un morceau n'est jamais envoyé aux navigateurs avant la révélation.
- Le serveur ne garde aucun état en mémoire entre deux requêtes (compatible Vercel).
- Le jeu ne lit jamais les CSV directement : seulement les JSON générés par `npm run normalize`
  ou les titres déjà convertis à l'import d'un profil.
- Si `supabase/schema.sql` change, le signaler dans la PR : il faut le relancer dans Supabase.
  `npm run verifier-supabase` dit ensuite si la base est à jour.
- Plus de nouveau dossier dans `data/players/` : un nouveau joueur crée son profil et importe ses CSV
  depuis le jeu (voir `npm run migrer-bibliotheques` pour les anciens).
- **Routes `GET` sans segment dynamique** (`/api/…/stats`, pas `/api/rooms/[code]/…`) : avec
  `cacheComponents`, Next essaie de les pré-générer au build. Lire `req.headers` ou `req.url`
  interrompt ce pré-rendu, et cette interruption ne doit pas être attrapée par `respond()`
  (le build l'affiche comme une erreur). Lire les en-têtes **avant** `respond()` :

  ```ts
  export async function GET(req: Request) {
    const token = accountTokenOf(req); // avant respond()
    return respond(() => myThing(token));
  }
  ```

  ou commencer par `await connection()` (comme `/api/persons`).
