import { updateProfileStyle } from "@/lib/accounts-style";
import { accountTokenOf, bodyOf, respond } from "@/lib/api";

/** Couleur du contour de la photo et phrase d'accroche. */
export async function PATCH(req: Request) {
  const body = await bodyOf(req);
  return respond(() => updateProfileStyle(accountTokenOf(req), body));
}
