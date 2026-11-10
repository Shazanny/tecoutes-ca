<!-- ⚠️ La cible (« base ») doit être `dev`, pas `main`. Seuls les relecteurs fusionnent `dev` vers `main`. -->

## Quoi

<!-- Ce que change la PR, en quelques lignes. -->

## Pourquoi

<!-- Le problème réglé ou l'idée ajoutée. Lien vers l'issue s'il y en a une : « Closes #12 » (en anglais, sinon GitHub ne ferme pas l'issue). -->

## Comment tester

<!-- Les étapes pour voir le changement dans le jeu (salon, profil, partie…). -->

1.

## Captures

<!-- Si l'interface change : avant / après. Sinon, supprimer cette section. -->

## Vérifications

- [ ] La CI est verte (lint, types, lecture des CSV, build)
- [ ] Testé dans le navigateur (par exemple avec `make simulation`), sans erreur dans la console
- [ ] Le propriétaire d'un morceau n'est jamais envoyé aux navigateurs avant la révélation
- [ ] Aucune donnée privée ajoutée : pas de `.env.local`, de `data/accounts/` ni de `data/local-db/`
- [ ] Le README est à jour si le fonctionnement change
- [ ] Si `supabase/schema.sql` change : le dire ici, il faut le relancer dans Supabase
