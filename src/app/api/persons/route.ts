import { connection } from "next/server";
import { respond } from "@/lib/api";
import { getPersons } from "@/lib/persons";

export async function GET() {
  await connection();
  return respond(async () => getPersons());
}
