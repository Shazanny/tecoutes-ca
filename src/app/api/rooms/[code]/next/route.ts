import { respond, tokenOf, type CodeContext } from "@/lib/api";
import { nextTrack } from "@/lib/game";

export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  return respond(() => nextTrack(code, tokenOf(req)));
}
