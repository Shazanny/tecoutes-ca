import type { NextConfig } from "next";
import { lanAddresses, MDNS_NAME } from "./src/lib/network";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // En dev, Next bloque les autres origines que localhost : on autorise
  // les PC du réseau local qui se connectent par l'IP ou par quiecoute.local.
  allowedDevOrigins: [
    MDNS_NAME,
    ...lanAddresses().map((a) => a.address),
    "192.168.*.*",
    "10.*.*.*",
    "172.*.*.*",
    "*.local",
  ],
  // Les bibliothèques générées sont lues avec fs à l'exécution (utile pour Vercel).
  outputFileTracingIncludes: {
    "/api/**": ["./data/generated/**", "./data/persons.json"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
