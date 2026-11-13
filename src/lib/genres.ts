import "server-only";
import { trackGenre } from "./deezer";

// Style Deezer d'un morceau, cherché à la révélation pour les statistiques d'écoute.
// Jamais bloquant : au-delà de 2 s, la révélation part sans le style.

const TIMEOUT_MS = 2000;

export async function genreFor(deezerId: number): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
  });
  try {
    return await Promise.race([trackGenre(deezerId).catch(() => null), late]);
  } finally {
    clearTimeout(timer);
  }
}
