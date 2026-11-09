import { bodyOf, respond, tokenOf, type CodeContext } from "@/lib/api";
import { addPick, removePick } from "@/lib/game";

export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  const body = await bodyOf<{ action?: string; deezerId?: number; pickId?: string }>(req);
  return respond(() =>
    body.action === "remove"
      ? removePick(code, tokenOf(req), String(body.pickId ?? ""))
      : addPick(code, tokenOf(req), Number(body.deezerId)),
  );
}
