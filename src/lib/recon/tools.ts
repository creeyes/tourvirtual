// Solo servidor: localiza los ejecutables externos de la reconstrucción 3D.
import { constants } from "node:fs";
import { access } from "node:fs/promises";
import path from "node:path";
import type { ReconTools } from "@/lib/types";

export type ToolName = "ffmpeg" | "ffprobe" | "colmap" | "brush" | "sips";

const ENV_OVERRIDE: Record<ToolName, string> = {
  ffmpeg: "FFMPEG_BIN",
  ffprobe: "FFPROBE_BIN",
  colmap: "COLMAP_BIN",
  brush: "BRUSH_BIN",
  sips: "SIPS_BIN",
};

/** tools/bin del proyecto (lo rellena scripts/setup-3d-mac.sh) y rutas de Homebrew, que la app de escritorio no siempre hereda. */
const EXTRA_DIRS = [path.resolve(process.cwd(), "tools", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];

async function isExecutable(file: string): Promise<boolean> {
  try {
    await access(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Ruta absoluta del ejecutable o null si no está instalado. */
export async function findTool(name: ToolName): Promise<string | null> {
  const override = process.env[ENV_OVERRIDE[name]]?.trim();
  if (override) return (await isExecutable(override)) ? override : null;

  const pathDirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  for (const dir of new Set([...EXTRA_DIRS, ...pathDirs])) {
    const candidate = path.join(dir, name);
    if (await isExecutable(candidate)) return candidate;
  }
  return null;
}

export async function getReconTools(): Promise<ReconTools> {
  const [ffmpeg, ffprobe, colmap, brush, sips] = await Promise.all(
    (["ffmpeg", "ffprobe", "colmap", "brush", "sips"] as const).map(findTool),
  );
  return { ffmpeg: !!ffmpeg, ffprobe: !!ffprobe, colmap: !!colmap, brush: !!brush, sips: !!sips };
}

/** Herramientas imprescindibles que faltan (sips solo hace falta si hay HEIC). */
export function missingTools(tools: ReconTools): ToolName[] {
  return (["ffmpeg", "ffprobe", "colmap", "brush"] as const).filter((t) => !tools[t]);
}
