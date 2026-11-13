import "server-only";
import { plainCoverSvg, tinyCoverUrl } from "./cover-blur";

// Mode pochette : télécharge la vignette minuscule de la pochette, côté serveur. Le navigateur ne
// reçoit que ses octets, jamais l'adresse Deezer (qui contient l'identifiant de l'album).

type TinyCover = { data: Uint8Array; type: string };

// Vignettes déjà téléchargées, par adresse (donc par pochette et par taille) : à 8 joueurs, chaque
// étape d'une manche fait une requête chez Deezer au lieu de 8. Une promesse par adresse : les PC qui
// demandent en même temps attendent le même téléchargement. Ce n'est qu'un cache (quelques centaines
// d'octets par vignette) : un échec n'y reste pas, on réessaiera à la demande suivante.
const g = globalThis as unknown as { __qeTinyCovers?: Map<string, Promise<TinyCover | null>> };
const MAX_CACHED = 300;

async function download(url: string): Promise<TinyCover | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.startsWith("image/")) return { data: new Uint8Array(await res.arrayBuffer()), type };
  } catch {
    // Deezer injoignable : on montre une case grise plutôt que rien.
  }
  return null;
}

function cached(url: string): Promise<TinyCover | null> {
  const cache = (g.__qeTinyCovers ??= new Map());
  const hit = cache.get(url);
  if (hit) return hit;
  const promise = download(url).then((cover) => {
    if (!cover) cache.delete(url);
    return cover;
  });
  cache.set(url, promise);
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return promise;
}

/** Octets de la vignette `size` × `size`, ou une case de couleur si ce n'est pas une pochette Deezer. */
export async function tinyCover(cover: string | null, size: number): Promise<TinyCover> {
  const url = cover ? tinyCoverUrl(cover, size) : null;
  const tiny = url ? await cached(url) : null;
  if (tiny) return tiny;
  // Faux Deezer (pochettes en SVG, avec les initiales de l'artiste) ou image indisponible.
  return { data: new TextEncoder().encode(plainCoverSvg(cover ?? "")), type: "image/svg+xml" };
}
