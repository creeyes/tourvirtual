// Solo servidor: material de captura (vídeos y fotos originales) de un tour 3D.
import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { resolveStoragePath } from "@/lib/storage";
import type { CaptureFile, CaptureKind } from "@/lib/types";

const VIDEO_EXT = new Set(["mov", "mp4", "m4v"]);
const PHOTO_EXT = new Set(["jpg", "jpeg", "png", "webp", "heic", "heif"]);

export function captureKindFromName(fileName: string): CaptureKind | null {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  if (VIDEO_EXT.has(ext)) return "video";
  if (PHOTO_EXT.has(ext)) return "photo";
  return null;
}

/** Extensión normalizada y segura para guardar en disco, o null si no se admite. */
export function captureExtension(fileName: string): string | null {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  return captureKindFromName(fileName) ? (ext === "jpeg" ? "jpg" : ext) : null;
}

export function captureDir(slug: string): string {
  return resolveStoragePath(["tours", slug, "capture"]);
}

export async function listCapture(slug: string): Promise<CaptureFile[]> {
  const dir = captureDir(slug);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const files = await Promise.all(
    names
      .filter((name) => !name.startsWith("tmp-"))
      .map(async (name): Promise<CaptureFile | null> => {
        const kind = captureKindFromName(name);
        if (!kind) return null;
        const info = await stat(path.join(dir, name)).catch(() => null);
        return info?.isFile() ? { name, kind, bytes: info.size } : null;
      }),
  );
  return files.filter((f): f is CaptureFile => f !== null).sort((a, b) => a.name.localeCompare(b.name));
}

export async function clearCapture(slug: string): Promise<void> {
  await rm(captureDir(slug), { recursive: true, force: true });
}
