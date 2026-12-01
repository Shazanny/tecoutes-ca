import { respond, tokenOf, type CodeContext } from "@/lib/api";
import { warmStyles } from "@/lib/game";

/** Analyse en avance des styles des bibliothèques présentes (hôte, salon avec un filtre de style). */
export async function POST(req: Request, ctx: CodeContext) {
  const { code } = await ctx.params;
  return respond(() => warmStyles(code, tokenOf(req)));
}
