# Contribuer

Tout passe par une pull request : personne ne pousse directement sur `dev` ni sur `main`.

## Les branches

- **`dev`** (branche par défaut) : le développement. Toutes les PR de fonctionnalités et de
  corrections arrivent ici.
- **`main`** : la version stable, celle qu'on lance pour jouer. Elle ne reçoit que des PR
  `dev` → `main`, quand dev est testée et prête.

## Le parcours d'un changement

1. **Partir de `dev` à jour**

   ```bash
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
   npm run test:import
   npm run build
   ```

   Et tester pour de vrai avec `npm run dev`. Pour ne pas toucher aux vraies parties ni aux
   profils, `QE_DATA_DIR` dans `.env.local` peut pointer vers une copie de `data/`.

3. **Commits courts, en français**, au présent : « Ajoute le malus du propriétaire »,
   « Corrige le chrono après un changement de vote ».

4. **Pousser et ouvrir la PR**

   ```bash
   git push -u origin feat/podium-anime
   gh pr create
   ```

   La PR vise `dev` (branche par défaut). Le modèle se remplit tout seul : quoi, pourquoi,
   comment tester, et une liste à cocher.

5. **Relecture** : l'autre personne est ajoutée automatiquement comme relecteur (`.github/CODEOWNERS`).
   La CI (« Vérifications ») doit être verte.

6. **Fusion** en « Squash and merge » : un seul commit par PR sur `dev`, avec le titre de la PR.
   La branche est supprimée automatiquement.

7. **Mise en production** : quand `dev` est prête, ouvrir une PR `dev` → `main`
   (`gh pr create --base main --head dev --title "Version du …"`), la fusionner en
   « Create a merge commit » pour garder l'historique, puis relancer le serveur depuis `main`.

## Règles du projet

- Le dépôt reste **privé** : il contient les bibliothèques musicales des joueurs.
- Jamais de clé secrète dans le code ni dans une PR : elles vont dans `.env.local`, qui n'est pas versionné.
- `data/accounts/` (profils, mots de passe chiffrés) et `data/local-db/` (parties) restent sur le PC
  qui fait tourner le serveur.
- Le propriétaire d'un morceau n'est jamais envoyé aux navigateurs avant la révélation.
- Le serveur ne garde aucun état en mémoire entre deux requêtes (compatible Vercel).
- Le jeu ne lit jamais les CSV directement : seulement les JSON générés par `npm run normalize`
  ou les titres déjà convertis à l'import d'un profil.
- Si `supabase/schema.sql` change, le signaler dans la PR : il faut le relancer dans Supabase.
