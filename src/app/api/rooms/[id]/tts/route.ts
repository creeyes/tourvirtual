import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { deleteStorageFile, saveTourFile } from "@/lib/storage";
import { getTtsStatus, synthesizeSpeech } from "@/lib/tts";

type Ctx = { params: Promise<{ id: string }> };

const ttsBodySchema = z
  .object({
    text: z.string().trim().min(1, "Escribe un texto de narración").max(2000),
  })
  .optional();

/** POST /api/rooms/[id]/tts — genera y cachea el MP3 de narración de una estancia. */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  if (!id) return jsonError(400, "ID de estancia no válido");

  const status = getTtsStatus();
  if (!status.available) {
    return jsonError(503, "Falta configurar OPENAI_API_KEY o ELEVENLABS_API_KEY en .env.local");
  }

  const room = await db.room.findUnique({
    where: { id },
    include: { tour: { select: { slug: true } } },
  });
  if (!room) return jsonError(404, "Estancia no encontrada");

  let overrideText: string | undefined;
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const raw: unknown = await request.json().catch(() => undefined);
    if (raw !== undefined) {
      const parsed = ttsBodySchema.safeParse(raw);
      if (!parsed.success) return jsonError(400, "Texto no válido", parsed.error.issues);
      overrideText = parsed.data?.text;
    }
  }

  const text = (overrideText ?? room.narrationText ?? "").trim();
  if (!text) return jsonError(400, "La estancia no tiene texto de narración");

  let audio: Uint8Array;
  let provider: string;
  try {
    const result = await synthesizeSpeech(text);
    audio = result.audio;
    provider = result.provider;
  } catch (error) {
    console.error("[POST /api/rooms/[id]/tts]", error);
    return jsonError(502, "No se pudo generar el audio con el proveedor TTS");
  }

  const fileName = `${room.id}-${randomUUID().slice(0, 8)}.mp3`;
  const audioRel = await saveTourFile(room.tour.slug, "tts", fileName, audio);

  await db.room.update({
    where: { id: room.id },
    data: {
      narrationText: text,
      narrationAudioPath: audioRel,
    },
  });

  if (room.narrationAudioPath && room.narrationAudioPath !== audioRel) {
    await deleteStorageFile(room.narrationAudioPath);
  }

  return Response.json({ narrationAudioPath: audioRel, provider }, { status: 201 });
}
