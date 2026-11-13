import { tokenOf, type CodeContext } from "@/lib/api";
import { blurredCoverFor, GameError } from "@/lib/game";

/** Mode pochette : la vignette floue de la manche en cours (jamais l'adresse de la vraie pochette). */
export async function GET(req: Request, ctx: CodeContext) {
  const token = tokenOf(req);
  const { code } = await ctx.params;
  try {
    const cover = await blurredCoverFor(code, token);
    return new Response(Buffer.from(cover.data), {
      headers: {
        "content-type": cover.type,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "x-cover-stage": String(cover.stage),
        "x-track-id": cover.trackId,
      },
    });
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Erreur du serveur, réessaie." }, { status: 500 });
  }
}
