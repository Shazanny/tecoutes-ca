import { createAccount } from "@/lib/accounts";
import { bodyOf, respond } from "@/lib/api";

/** Création d'un profil : prénom + mot de passe. */
export async function POST(req: Request) {
  const body = await bodyOf(req);
  return respond(() => createAccount(body));
}
