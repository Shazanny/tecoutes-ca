import { logout } from "@/lib/accounts";
import { accountTokenOf, respond } from "@/lib/api";

export async function POST(req: Request) {
  return respond(() => logout(accountTokenOf(req)));
}
