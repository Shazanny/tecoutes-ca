import { join, resolve } from "node:path";

/**
 * Dossier des données (personnes, bibliothèques générées, parties, profils).
 * Par défaut `data/` dans le projet ; QE_DATA_DIR permet d'en utiliser un autre,
 * par exemple pour tester sans toucher aux parties en cours.
 */
export function dataDir(...parts: string[]): string {
  const root = process.env.QE_DATA_DIR ? resolve(process.env.QE_DATA_DIR) : join(process.cwd(), "data");
  return join(root, ...parts);
}
