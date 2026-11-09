import { respond } from "@/lib/api";
import { searchCatalog } from "@/lib/game";

// Passe par le serveur : l'API Deezer n'envoie pas d'en-têtes CORS.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return respond(() => searchCatalog(q));
}
