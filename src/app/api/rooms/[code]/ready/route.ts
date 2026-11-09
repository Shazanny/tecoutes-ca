import { bodyOf, respond, tokenOf, type CodeContext } from "@/lib/api";
import { setReady } from "@/lib/game";

export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  const body = await bodyOf(req);
  return respond(() => setReady(code, tokenOf(req), Boolean(body.ready)));
}
