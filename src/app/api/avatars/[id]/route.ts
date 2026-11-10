import { avatarOf } from "@/lib/accounts";

/** Photo de profil importée dans le jeu. L'URL change à chaque nouvelle photo (?v=…). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const avatar = await avatarOf(id);
  if (!avatar) return new Response("Introuvable", { status: 404 });
  return new Response(Buffer.from(avatar.data), {
    headers: {
      "content-type": avatar.type,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
