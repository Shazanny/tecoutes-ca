import "server-only";
import { GameError } from "./game";

export type CodeContext = { params: Promise<{ code: string }> };

export function tokenOf(req: Request): string | null {
  return req.headers.get("x-player-token");
}

/** Jeton de session du profil (page « Mon profil »). */
export function accountTokenOf(req: Request): string | null {
  return req.headers.get("x-account-token");
}

export async function bodyOf<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

/** Exécute une action et renvoie du JSON ; les erreurs de jeu deviennent des messages lisibles. */
export async function respond(fn: () => Promise<unknown>): Promise<Response> {
  try {
    const data = await fn();
    return Response.json(data ?? { ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Erreur du serveur, réessaie." }, { status: 500 });
  }
}
