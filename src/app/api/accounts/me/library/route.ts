import { importLibraryFiles } from "@/lib/accounts";
import { accountTokenOf, respond } from "@/lib/api";
import { GameError } from "@/lib/game";

/** Import de un ou plusieurs CSV (formulaire multipart, champ « file »). */
export async function POST(req: Request) {
  return respond(async () => {
    let files: File[];
    try {
      files = (await req.formData()).getAll("file").filter((f): f is File => f instanceof File);
    } catch {
      throw new GameError(400, "Envoi du fichier impossible, réessaie.");
    }
    return importLibraryFiles(accountTokenOf(req), files);
  });
}
