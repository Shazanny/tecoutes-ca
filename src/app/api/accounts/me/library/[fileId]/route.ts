import { removeLibraryFile } from "@/lib/accounts";
import { accountTokenOf, respond } from "@/lib/api";

export async function DELETE(req: Request, ctx: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await ctx.params;
  return respond(() => removeLibraryFile(accountTokenOf(req), fileId));
}
