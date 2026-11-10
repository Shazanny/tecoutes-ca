# Contribuer

Tout passe par une pull request : personne ne pousse directement sur `main`.

## Le parcours d'un changement

1. **Partir de `main` à jour**

   ```bash
   git switch main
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

   Le modèle de PR se remplit tout seul : quoi, pourquoi, comment tester, et une liste à cocher.

5. **Relecture** : l'autre personne est ajoutée automatiquement comme relecteur (`.github/CODEOWNERS`).
   La CI (« Vérifications ») doit être verte.

6. **Fusion** en « Squash and merge » : un seul commit par PR sur `main`, avec le titre de la PR.
   La branche est supprimée automatiquement.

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
