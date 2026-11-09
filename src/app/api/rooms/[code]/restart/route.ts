import { respond, tokenOf, type CodeContext } from "@/lib/api";
import { restart } from "@/lib/game";

export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  return respond(() => restart(code, tokenOf(req)));
}
