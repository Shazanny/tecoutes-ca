import { respond, tokenOf, type CodeContext } from "@/lib/api";
import { previewFor } from "@/lib/game";

export async function GET(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  return respond(() => previewFor(code, tokenOf(req)));
}
