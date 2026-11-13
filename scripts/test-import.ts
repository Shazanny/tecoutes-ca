// Vérifie la lecture des faux CSV de data/fixtures (un par format d'export).
//   npm run test:import   (comme dans la CI)
// Les tests eux-mêmes sont dans src/lib/import.test.ts, sous node:test : npm test les lance aussi.
// Exécuté directement, ce fichier les fait tourner et quitte en erreur si l'un échoue.

import "../src/lib/import.test";
