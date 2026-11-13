import "server-only";
import { authAccount } from "./accounts";
import { cleanColor, cleanTagline } from "./profile-style";
import { getStore } from "./store";

/**
 * Couleur du contour de la photo et phrase d'accroche. Seuls les champs envoyés changent :
 * `{ color: null }` retire la couleur, `{ tagline: "" }` retire la phrase.
 */
export async function updateProfileStyle(token: string | null, body: { color?: unknown; tagline?: unknown }) {
  const account = await authAccount(token);
  const patch: { color?: string | null; tagline?: string | null } = {};
  if ("color" in body) patch.color = cleanColor(body.color);
  if ("tagline" in body) patch.tagline = cleanTagline(body.tagline);
  await getStore().updateAccount(account.id, patch);
  return patch;
}
