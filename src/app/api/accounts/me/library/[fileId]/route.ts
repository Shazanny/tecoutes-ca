import { importLibraryFiles, removeLibraryFile } from "@/lib/accounts";
import { accountTokenOf, respond } from "@/lib/api";
import { GameError } from "@/lib/game";

type FileContext = { params: Promise<{ fileId: string }> };

/** Remplace ce fichier par un nouveau CSV (formulaire multipart, champ « file »). */
export async function POST(req: Request, ctx: FileContext) {
  const { fileId } = await ctx.params;
  return respond(async () => {
    let files: File[];
    try {
      files = (await req.formData()).getAll("file").filter((f): f is File => f instanceof File);
    } catch {
      throw new GameError(400, "Envoi du fichier impossible, réessaie.");
    }
    return importLibraryFiles(accountTokenOf(req), files, fileId);
  });
}

export async function DELETE(req: Request, ctx: FileContext) {
  const { fileId } = await ctx.params;
  return respond(() => removeLibraryFile(accountTokenOf(req), fileId));
}
