#!/usr/bin/env node
// Convierte un .ply de Gaussian Splatting a .spz (formato comprimido, ~10× más ligero).
// Uso: node scripts/recon/ply-to-spz.mjs <entrada.ply> <salida.spz> [maxSh]
import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { transcodeSpz } from "@sparkjsdev/spark";

const [input, output, maxShArg = "3"] = process.argv.slice(2);
if (!input || !output) {
  console.error("Uso: node ply-to-spz.mjs <entrada.ply> <salida.spz> [maxSh]");
  process.exit(1);
}

const started = Date.now();
const fileBytes = new Uint8Array(await readFile(input));
const { fileBytes: spz } = await transcodeSpz({
  inputs: [{ fileBytes, pathOrUrl: basename(input) }],
  maxSh: Number(maxShArg),
});
await writeFile(output, spz);
const mb = (n) => (n / 1024 / 1024).toFixed(1);
console.log(`SPZ: ${mb(fileBytes.length)} MB → ${mb(spz.length)} MB en ${((Date.now() - started) / 1000).toFixed(1)} s`);
