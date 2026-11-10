import { deleteAccount, myAccount, renameAccount } from "@/lib/accounts";
import { accountTokenOf, bodyOf, respond } from "@/lib/api";

/** Mon profil, avec la liste de mes titres (jamais visible par les autres). */
export async function GET(req: Request) {
  return respond(() => myAccount(accountTokenOf(req)));
}

export async function PATCH(req: Request) {
  const body = await bodyOf(req);
  return respond(() => renameAccount(accountTokenOf(req), body));
}

export async function DELETE(req: Request) {
  return respond(() => deleteAccount(accountTokenOf(req)));
}
