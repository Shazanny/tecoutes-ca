import { login } from "@/lib/accounts";
import { bodyOf, respond } from "@/lib/api";

export async function POST(req: Request) {
  const body = await bodyOf(req);
  return respond(() => login(body));
}
