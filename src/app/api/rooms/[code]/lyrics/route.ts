import { respond, tokenOf, type CodeContext } from "@/lib/api";
import { lyricsFor } from "@/lib/game";

export async function GET(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  return respond(() => lyricsFor(code, tokenOf(req)));
}
