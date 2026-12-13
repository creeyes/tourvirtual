import os from "node:os";

/**
 * IPv4 privadas de la máquina (WiFi / Ethernet), sin loopback ni interfaces internas.
 * Compartido por scripts/dev.mjs (para imprimir la URL) y next.config.ts (allowedDevOrigins).
 * @returns {string[]}
 */
export function getLocalIPv4s() {
  /** @type {string[]} */
  const ips = [];
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const addr of addresses ?? []) {
      if (addr.family === "IPv4" && !addr.internal && !addr.address.startsWith("169.254.")) {
        ips.push(addr.address);
      }
    }
  }
  return ips;
}
