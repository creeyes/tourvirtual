import { randomUUID } from "node:crypto";
import { rename, rm } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { captureDir, captureExtension } from "@/lib/recon/capture";
import { isReconRunning } from "@/lib/recon/jobs";
import { initialRoomName, processAuxImage, processUploadedPhoto } from "@/lib/imageProcess";
import { createPhotoRoom } from "@/lib/rooms";
import { slugParamSchema } from "@/lib/schemas";
import { deleteStorageFile, resolveStoragePath, saveTourStream } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string }> };

const UPLOAD_TYPES = new Set(["photo", "plan", "hotspot", "capture"]);

/**
 * POST /api/tours/[slug]/upload?type=photo|plan|hotspot|capture&filename=...
 * Lee request.body como stream directo a disco (NUNCA request.formData()).
 */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { slug } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success) return jsonError(400, "Slug no válido");

  const url = new URL(request.url);
  const uploadType = url.searchParams.get("type") ?? "photo";
  if (!UPLOAD_TYPES.has(uploadType)) {
    return jsonError(400, "Tipo de subida no soportado");
  }

  if (!request.body) {
    return jsonError(400, "Cuerpo de archivo vacío");
  }

  const tour = await db.tour.findUnique({
    where: { slug },
    select: { id: true, floorplanPath: true, _count: { select: { rooms: true } } },
  });
  if (!tour) return jsonError(404, "Tour no encontrado");

  const fileId = randomUUID().slice(0, 12);

  if (uploadType === "capture") {
    // Material de un tour 3D: vídeo o foto original, sin procesar (se procesa al generar el 3D).
    if (isReconRunning(slug)) return jsonError(409, "Espera a que termine de generarse el 3D");
    const rawName = url.searchParams.get("filename") ?? "";
    const ext = captureExtension(rawName);
    if (!ext) return jsonError(400, "Formato no admitido. Sube vídeos (.mov, .mp4) o fotos (.jpg, .png, .heic).");
    const order = Date.now().toString(36);
    const tempRel = await saveTourStream(slug, "capture", `tmp-${fileId}.${ext}`, request.body);
    const finalName = `${order}_${fileId}.${ext}`;
    await rename(resolveStoragePath(tempRel.split("/")), path.join(captureDir(slug), finalName));
    return Response.json({ name: finalName }, { status: 201 });
  }

  if (uploadType === "photo") {
    const tempRel = await saveTourStream(slug, "photos", `tmp-${fileId}.bin`, request.body);
    const tempAbs = resolveStoragePath(tempRel.split("/"));

    let processed;
    try {
      processed = await processUploadedPhoto(slug, fileId, tempAbs);
    } catch (error) {
      await rm(tempAbs, { force: true });
      console.error("[POST /api/tours/[slug]/upload photo]", error);
      return jsonError(400, "No se pudo procesar la imagen. Comprueba que sea una foto válida.");
    }

    const rawName = url.searchParams.get("filename") ?? request.headers.get("x-file-name");
    const roomName = initialRoomName(rawName, tour._count.rooms + 1);
    const room = await createPhotoRoom(slug, { name: roomName, ...processed });
    return room ? Response.json(room, { status: 201 }) : jsonError(404, "Tour no encontrado");
  }

  if (uploadType === "plan") {
    const tempRel = await saveTourStream(slug, "plan", `tmp-${fileId}.bin`, request.body);
    const tempAbs = resolveStoragePath(tempRel.split("/"));

    let floorplanPath: string;
    try {
      floorplanPath = await processAuxImage(slug, "plan", fileId, tempAbs, 2048);
    } catch (error) {
      await rm(tempAbs, { force: true });
      console.error("[POST /api/tours/[slug]/upload plan]", error);
      return jsonError(400, "No se pudo procesar el plano. Comprueba que sea una imagen válida.");
    }

    await db.tour.update({ where: { id: tour.id }, data: { floorplanPath } });
    if (tour.floorplanPath && tour.floorplanPath !== floorplanPath) {
      await deleteStorageFile(tour.floorplanPath);
    }
    return Response.json({ floorplanPath }, { status: 201 });
  }

  // uploadType === "hotspot"
  const tempRel = await saveTourStream(slug, "hotspots", `tmp-${fileId}.bin`, request.body);
  const tempAbs = resolveStoragePath(tempRel.split("/"));

  let imagePath: string;
  try {
    imagePath = await processAuxImage(slug, "hotspots", fileId, tempAbs, 1600);
  } catch (error) {
    await rm(tempAbs, { force: true });
    console.error("[POST /api/tours/[slug]/upload hotspot]", error);
    return jsonError(400, "No se pudo procesar la imagen del punto de información.");
  }

  return Response.json({ imagePath }, { status: 201 });
}
