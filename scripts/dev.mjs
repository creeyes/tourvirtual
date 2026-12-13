#!/usr/bin/env node
// Arranca `next dev -H 0.0.0.0` y muestra la URL con la IP local para abrirla desde el móvil.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { getLocalIPv4s } from "./localIp.mjs";

const PORT = process.env.PORT ?? "3000";
const ips = getLocalIPv4s();

const line = "─".repeat(52);
console.log(`\n${line}`);
console.log("  Tour Virtual · servidor de desarrollo");
console.log(`  PC:     http://localhost:${PORT}`);
if (ips.length === 0) {
  console.log("  Móvil:  (no se ha detectado IP local: ¿estás conectado a la WiFi?)");
} else {
  for (const ip of ips) console.log(`  Móvil:  http://${ip}:${PORT}`);
}
console.log(`${line}\n`);

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const child = spawn(process.execPath, [nextBin, "dev", "-H", "0.0.0.0", "-p", PORT, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: process.env,
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code) => process.exit(code ?? 0));
