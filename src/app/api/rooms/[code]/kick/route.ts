import { bodyOf, respond, tokenOf, type CodeContext } from "@/lib/api";
import { kickPlayer } from "@/lib/game";

export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  const body = await bodyOf(req);
  return respond(() => kickPlayer(code, tokenOf(req), String(body.playerId ?? "")));
}
