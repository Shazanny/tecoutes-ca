import { respond, tokenOf, type CodeContext } from "@/lib/api";
import { startGame } from "@/lib/game";

export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  return respond(() => startGame(code, tokenOf(req)));
}
