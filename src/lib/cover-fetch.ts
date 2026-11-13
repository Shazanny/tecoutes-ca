import "server-only";
import { plainCoverSvg, tinyCoverUrl } from "./cover-blur";

// Mode pochette : télécharge la vignette minuscule de la pochette, côté serveur. Le navigateur ne
// reçoit que ses octets, jamais l'adresse Deezer (qui contient l'identifiant de l'album).

/** Octets de la vignette `size` × `size`, ou une case de couleur si ce n'est pas une pochette Deezer. */
export async function tinyCover(cover: string | null, size: number): Promise<{ data: Uint8Array; type: string }> {
  const url = cover ? tinyCoverUrl(cover, size) : null;
  if (url) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
      const type = res.headers.get("content-type") ?? "";
      if (res.ok && type.startsWith("image/")) return { data: new Uint8Array(await res.arrayBuffer()), type };
    } catch {
      // Deezer injoignable : on montre une case grise plutôt que rien.
    }
  }
  // Faux Deezer (pochettes en SVG, avec les initiales de l'artiste) ou image indisponible.
  return { data: new TextEncoder().encode(plainCoverSvg(cover ?? "")), type: "image/svg+xml" };
}
