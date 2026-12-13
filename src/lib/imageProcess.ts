// Solo servidor: procesado de fotos con sharp (EXIF, redimensión, WebP y miniatura).
import { rm } from "node:fs/promises";
import sharp from "sharp";
import { resolveStoragePath, tourRelativePath, type TourSubdir } from "./storage";

const MAX_DIMENSION = 2560;
const PHOTO_QUALITY = 84;
const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 320;
const THUMB_QUALITY = 76;

export interface ProcessedPhoto {
  photoPath: string;
  thumbPath: string;
  photoWidth: number;
  photoHeight: number;
}

/**
 * Procesa una imagen auxiliar (plano o foto de punto de info) ya escrita en disco:
 * corrige EXIF, limita el lado mayor y convierte a WebP. Borra el temporal al terminar.
 */
export async function processAuxImage(
  slug: string,
  subdir: Extract<TourSubdir, "plan" | "hotspots">,
  fileId: string,
  tempAbsolutePath: string,
  maxDimension: number,
): Promise<string> {
  const rel = tourRelativePath(slug, subdir, `${fileId}.webp`);
  const abs = resolveStoragePath(rel.split("/"));
  try {
    await sharp(tempAbsolutePath)
      .rotate()
      .resize({
        width: maxDimension,
        height: maxDimension,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: PHOTO_QUALITY })
      .toFile(abs);
    return rel;
  } finally {
    await rm(tempAbsolutePath, { force: true });
  }
}

/**
 * Procesa una imagen ya escrita en disco (sin cargarla antes por formData):
 * corrige orientación EXIF, reduce a <= 2560 px de lado mayor, convierte a WebP
 * y genera miniatura. Borra siempre el archivo temporal al terminar.
 */
export async function processUploadedPhoto(
  slug: string,
  fileId: string,
  tempAbsolutePath: string,
): Promise<ProcessedPhoto> {
  const photoRel = tourRelativePath(slug, "photos", `${fileId}.webp`);
  const thumbRel = tourRelativePath(slug, "photos", `${fileId}-thumb.webp`);
  const photoAbs = resolveStoragePath(photoRel.split("/"));
  const thumbAbs = resolveStoragePath(thumbRel.split("/"));

  try {
    const info = await sharp(tempAbsolutePath)
      .rotate()
      .resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: PHOTO_QUALITY })
      .toFile(photoAbs);

    await sharp(photoAbs)
      .resize({
        width: THUMB_WIDTH,
        height: THUMB_HEIGHT,
        fit: "cover",
        position: "attention",
      })
      .webp({ quality: THUMB_QUALITY })
      .toFile(thumbAbs);

    return {
      photoPath: photoRel,
      thumbPath: thumbRel,
      photoWidth: info.width,
      photoHeight: info.height,
    };
  } finally {
    await rm(tempAbsolutePath, { force: true });
  }
}

const GENERIC_CAMERA_RE = /^(img|dsc|pxl|mvimg|photo|whatsapp|screenshot|image)[\s_-]*\d+/i;

/** Limpia el nombre de archivo para usarlo como nombre inicial de la estancia. */
export function initialRoomName(rawFileName: string | null, fallbackIndex: number): string {
  if (!rawFileName) return `Estancia ${fallbackIndex}`;
  const base = rawFileName.replace(/\.[^.]+$/, "").trim();
  if (!base || GENERIC_CAMERA_RE.test(base) || /^\d+$/.test(base)) {
    return `Estancia ${fallbackIndex}`;
  }
  const cleaned = base
    .replace(/^\d+[\s._-]+/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return `Estancia ${fallbackIndex}`;
  return (cleaned[0].toUpperCase() + cleaned.slice(1)).slice(0, 80);
}
