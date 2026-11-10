import { respond, tokenOf, type CodeContext } from "@/lib/api";
import { closeRoom } from "@/lib/game";

/** L'hôte ferme le salon : il est supprimé pour tout le monde. */
export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  return respond(() => closeRoom(code, tokenOf(req)));
}
