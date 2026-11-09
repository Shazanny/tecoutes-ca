import { bodyOf, respond, type CodeContext } from "@/lib/api";
import { joinRoom } from "@/lib/game";

export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  return respond(async () => joinRoom(code, await bodyOf(req)));
}
