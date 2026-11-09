// Adresses IPv4 de ce PC sur le réseau local (pour que les autres PC s'y connectent).
// Pas d'import "server-only" ici : ce fichier est aussi lu par next.config.ts.

import { networkInterfaces } from "node:os";

export const MDNS_NAME = "quiecoute.local";
export const DEFAULT_PORT = 4747;

// Cartes réseau virtuelles (WSL, Hyper-V, VirtualBox…) : inaccessibles depuis les autres PC.
const VIRTUAL = /vethernet|wsl|hyper-v|virtualbox|vmware|vbox|docker|loopback|bluetooth|default switch/i;

export function lanAddresses(): { name: string; address: string }[] {
  const out: { name: string; address: string }[] = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    if (VIRTUAL.test(name)) continue;
    for (const a of addrs ?? []) {
      if (a.family !== "IPv4" || a.internal || a.address.startsWith("169.254.")) continue;
      out.push({ name, address: a.address });
    }
  }
  // Wi-Fi d'abord, puis Ethernet.
  return out.sort((a, b) => Number(/wi-?fi|wlan/i.test(b.name)) - Number(/wi-?fi|wlan/i.test(a.name)));
}
