import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { initialRoomName, processAuxImage, processUploadedPhoto } from "@/lib/imageProcess";
import { createPhotoRoom } from "@/lib/rooms";
import { slugParamSchema } from "@/lib/schemas";
import { deleteStorageFile, resolveStoragePath, saveTourStream } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string }> };

const UPLOAD_TYPES = new Set(["photo", "plan", "hotspot", "splat"]);
const SPLAT_EXTS = new Set(["spz", "ply", "splat", "ksplat", "sog"]);

/**
 * POST /api/tours/[slug]/upload?type=photo|plan|hotspot&filename=...
 * Lee request.body como stream directo a disco (NUNCA request.formData()).
 */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { slug } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success) return jsonError(400, "Slug no válido");

  const url = new URL(request.url);
  const uploadType = url.searchParams.get("type") ?? "photo";
  if (!UPLOAD_TYPES.has(uploadType)) {
    return jsonError(400, "Tipo de subida no soportado en esta fase");
  }

  if (!request.body) {
    return jsonError(400, "Cuerpo de archivo vacío");
  }

  const tour = await db.tour.findUnique({
    where: { slug },
    select: { id: true, mode: true, floorplanPath: true, splatPath: true, _count: { select: { rooms: true } } },
  });
  if (!tour) return jsonError(404, "Tour no encontrado");

  const fileId = randomUUID().slice(0, 12);

  if (uploadType === "photo") {
    if (tour.mode !== "PHOTOS") {
      return jsonError(400, "Este tour no es de modo FOTOS");
    }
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

  if (uploadType === "splat") {
    if (tour.mode !== "SPLAT") {
      return jsonError(400, "Este tour no es de modo VÍDEO 3D");
    }
    const rawName = url.searchParams.get("filename") ?? request.headers.get("x-file-name") ?? "scene.spz";
    const dot = rawName.lastIndexOf(".");
    const ext = dot >= 0 ? rawName.slice(dot + 1).toLowerCase() : "";
    if (!SPLAT_EXTS.has(ext)) {
      return jsonError(400, "Formato 3D no soportado. Usa .spz, .ply, .splat, .ksplat o .sog");
    }

    const splatPath = await saveTourStream(slug, "splat", `${fileId}.${ext}`, request.body);
    await db.tour.update({ where: { id: tour.id }, data: { splatPath } });
    if (tour.splatPath && tour.splatPath !== splatPath) {
      await deleteStorageFile(tour.splatPath);
    }
    return Response.json({ splatPath }, { status: 201 });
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
