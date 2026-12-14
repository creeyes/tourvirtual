// Solo servidor: usa node:fs. No importar desde componentes cliente.
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";

/** Carpeta raíz de los archivos subidos (fuera de public/). */
export const STORAGE_ROOT = path.resolve(process.cwd(), "storage");

export const TOUR_SUBDIRS = ["photos", "plan", "splat", "tts", "hotspots", "capture"] as const;
export type TourSubdir = (typeof TOUR_SUBDIRS)[number];

const SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

export class UnsafePathError extends Error {
  constructor(message = "Ruta no permitida") {
    super(message);
    this.name = "UnsafePathError";
  }
}

/** Valida un segmento de ruta: sin «..», sin separadores ni caracteres raros. */
function assertSafeSegment(segment: string): void {
  if (!SEGMENT_RE.test(segment) || segment === "." || segment === ".." || segment.startsWith("..")) {
    throw new UnsafePathError();
  }
}

/**
 * Convierte segmentos relativos (p. ej. ["tours", "mi-casa", "photos", "a.webp"]) en una ruta
 * absoluta dentro de storage/. Lanza UnsafePathError si se intenta salir de la carpeta.
 */
export function resolveStoragePath(segments: readonly string[]): string {
  if (segments.length === 0) throw new UnsafePathError();
  segments.forEach(assertSafeSegment);
  const absolute = path.resolve(STORAGE_ROOT, ...segments);
  if (!absolute.startsWith(STORAGE_ROOT + path.sep)) throw new UnsafePathError();
  return absolute;
}

/** Ruta relativa (con «/») que se guarda en la BD y se sirve en /api/files/<ruta>. */
export function tourRelativePath(slug: string, subdir: TourSubdir, fileName: string): string {
  const segments = ["tours", slug, subdir, fileName];
  resolveStoragePath(segments);
  return segments.join("/");
}

export function tourDir(slug: string): string {
  return resolveStoragePath(["tours", slug]);
}

async function ensureParentDir(absolute: string): Promise<void> {
  await mkdir(path.dirname(absolute), { recursive: true });
}

/** Guarda un buffer en storage/tours/<slug>/<subdir>/<fileName>. Devuelve la ruta relativa. */
export async function saveTourFile(
  slug: string,
  subdir: TourSubdir,
  fileName: string,
  data: Uint8Array,
): Promise<string> {
  const relative = tourRelativePath(slug, subdir, fileName);
  const absolute = resolveStoragePath(relative.split("/"));
  await ensureParentDir(absolute);
  await writeFile(absolute, data);
  return relative;
}

/** Guarda un stream web (p. ej. request.body) directamente a disco, sin cargarlo en memoria. */
export async function saveTourStream(
  slug: string,
  subdir: TourSubdir,
  fileName: string,
  body: ReadableStream<Uint8Array>,
): Promise<string> {
  const relative = tourRelativePath(slug, subdir, fileName);
  const absolute = resolveStoragePath(relative.split("/"));
  await ensureParentDir(absolute);
  await pipeline(Readable.fromWeb(body as NodeReadableStream<Uint8Array>), createWriteStream(absolute));
  return relative;
}

/** Borra un archivo individual dentro de storage/ (no falla si no existe). */
export async function deleteStorageFile(relativePath: string | null | undefined): Promise<void> {
  if (!relativePath) return;
  const absolute = resolveStoragePath(relativePath.split("/"));
  await rm(absolute, { force: true });
}

/** Borra la carpeta entera de un tour (no falla si no existe). */
export async function deleteTourDir(slug: string): Promise<void> {
  await rm(tourDir(slug), { recursive: true, force: true });
}

export interface StoredFileInfo {
  absolute: string;
  size: number;
  mtime: Date;
}

/** Devuelve la información del archivo o null si no existe o no es un archivo. */
export async function statStorageFile(segments: readonly string[]): Promise<StoredFileInfo | null> {
  const absolute = resolveStoragePath(segments);
  try {
    const info = await stat(absolute);
    if (!info.isFile()) return null;
    return { absolute, size: info.size, mtime: info.mtime };
  } catch {
    return null;
  }
}

/** Stream web de un archivo (o de un rango de bytes, ambos inclusive). */
export function openStorageStream(absolute: string, start?: number, end?: number): ReadableStream<Uint8Array> {
  const nodeStream = createReadStream(absolute, { start, end });
  return Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
}
