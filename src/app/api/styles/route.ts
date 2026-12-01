import { connection } from "next/server";
import { respond } from "@/lib/api";
import { styleOptions } from "@/lib/style-options";

/** Styles proposés pour une partie : ?persons=lenny,hamza (totaux par style, sans dire qui a quoi). */
export async function GET(req: Request) {
  await connection();
  const persons = (new URL(req.url).searchParams.get("persons") ?? "").split(",").filter(Boolean);
  return respond(() => styleOptions(persons));
}
