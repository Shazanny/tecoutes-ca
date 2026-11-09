import { respond } from "@/lib/api";
import { lanAddresses, MDNS_NAME } from "@/lib/network";

/** Adresses à donner aux autres joueurs pour se connecter à ce PC. */
export async function GET(req: Request) {
  const host = req.headers.get("host") ?? "";
  const port = host.includes(":") ? host.split(":").pop() : (process.env.PORT ?? "4747");
  return respond(async () => ({
    urls: [`http://${MDNS_NAME}:${port}`, ...lanAddresses().map((a) => `http://${a.address}:${port}`)],
  }));
}
