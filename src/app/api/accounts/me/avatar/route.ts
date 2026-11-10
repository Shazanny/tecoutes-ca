import { MAX_AVATAR_BYTES, removeAvatar, setAvatar } from "@/lib/accounts";
import { accountTokenOf, respond } from "@/lib/api";
import { GameError } from "@/lib/game";

/** Nouvelle photo : les octets de l'image dans le corps de la requête. */
export async function POST(req: Request) {
  return respond(async () => {
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > MAX_AVATAR_BYTES) throw new GameError(400, "Photo trop lourde (512 Ko maximum).");
    const data = new Uint8Array(await req.arrayBuffer());
    return setAvatar(accountTokenOf(req), data);
  });
}

export async function DELETE(req: Request) {
  return respond(() => removeAvatar(accountTokenOf(req)));
}
