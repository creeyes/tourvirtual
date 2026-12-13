import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { initialRoomName, processUploadedPhoto } from "@/lib/imageProcess";
import { createPhotoRoom } from "@/lib/rooms";
import { slugParamSchema } from "@/lib/schemas";
import { resolveStoragePath, saveTourStream } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string }> };

/**
 * POST /api/tours/[slug]/upload?type=photo&filename=...
 * Lee request.body como stream directo a disco (NUNCA request.formData()).
 */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { slug } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success) return jsonError(400, "Slug no válido");

  const url = new URL(request.url);
  const uploadType = url.searchParams.get("type") ?? "photo";
  if (uploadType !== "photo") {
    return jsonError(400, "Tipo de subida no soportado en esta fase");
  }

  if (!request.body) {
    return jsonError(400, "Cuerpo de archivo vacío");
  }

  const tour = await db.tour.findUnique({
    where: { slug },
    select: { id: true, mode: true, _count: { select: { rooms: true } } },
  });
  if (!tour) return jsonError(404, "Tour no encontrado");
  if (tour.mode !== "PHOTOS") {
    return jsonError(400, "Este tour no es de modo FOTOS");
  }

  const fileId = randomUUID().slice(0, 12);
  const tempRel = await saveTourStream(slug, "photos", `tmp-${fileId}.bin`, request.body);
  const tempAbs = resolveStoragePath(tempRel.split("/"));

  let processed;
  try {
    processed = await processUploadedPhoto(slug, fileId, tempAbs);
  } catch (error) {
    await rm(tempAbs, { force: true });
    console.error("[POST /api/tours/[slug]/upload]", error);
    return jsonError(400, "No se pudo procesar la imagen. Comprueba que sea un archivo de foto válido.");
  }

  const rawName = url.searchParams.get("filename") ?? request.headers.get("x-file-name");
  const roomName = initialRoomName(rawName, tour._count.rooms + 1);

  const room = await createPhotoRoom(slug, { name: roomName, ...processed });
  if (!room) return jsonError(404, "Tour no encontrado");

  return Response.json(room, { status: 201 });
}
