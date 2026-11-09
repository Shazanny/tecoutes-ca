import { connection } from "next/server";
import { bodyOf, respond } from "@/lib/api";
import { createRoom, listOpenRooms } from "@/lib/game";

export async function GET() {
  await connection();
  return respond(() => listOpenRooms());
}

export async function POST(req: Request) {
  return respond(async () => createRoom(await bodyOf(req)));
}
