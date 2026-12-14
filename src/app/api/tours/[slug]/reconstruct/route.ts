import { connection } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, parseBody } from "@/lib/http";
import { listCapture } from "@/lib/recon/capture";
import { cancelRecon, getReconLogTail, reconcileReconStatus, startRecon } from "@/lib/recon/jobs";
import { getReconTools, missingTools } from "@/lib/recon/tools";
import { slugParamSchema } from "@/lib/schemas";
import { toReconState } from "@/lib/serialize";
import { RECON_QUALITIES, type ReconInfo } from "@/lib/types";

type Ctx = { params: Promise<{ slug: string }> };

const startSchema = z.object({ quality: z.enum(RECON_QUALITIES).default("high") });

async function readSlug(ctx: Ctx): Promise<string | null> {
  const { slug } = await ctx.params;
  return slugParamSchema.safeParse(slug).success ? slug : null;
}

/** GET — estado de la reconstrucción, material subido, herramientas instaladas y registro. */
export async function GET(_request: Request, ctx: Ctx): Promise<Response> {
  await connection();
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");

  await reconcileReconStatus(slug);
  const tour = await db.tour.findUnique({ where: { slug } });
  if (!tour) return jsonError(404, "Tour no encontrado");

  const [capture, tools, logTail] = await Promise.all([listCapture(slug), getReconTools(), getReconLogTail(slug)]);
  const info: ReconInfo = { state: toReconState(tour), capture, tools, logTail };
  return Response.json(info);
}

/** POST { quality } — lanza la reconstrucción en segundo plano. */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const parsed = await parseBody(request, startSchema);
  if (!parsed.ok) return parsed.response;

  const tour = await db.tour.findUnique({ where: { slug }, select: { mode: true } });
  if (!tour) return jsonError(404, "Tour no encontrado");
  if (tour.mode !== "SPLAT") return jsonError(400, "Este proyecto no es un tour 3D");

  const missing = missingTools(await getReconTools());
  if (missing.length > 0) {
    return jsonError(412, `Faltan herramientas: ${missing.join(", ")}. Ejecuta «npm run setup:3d» en el Mac.`);
  }
  if ((await listCapture(slug)).length === 0) return jsonError(400, "Sube primero un vídeo o fotos");

  const result = await startRecon(slug, parsed.data.quality);
  if (result.ok) return new Response(null, { status: 202 });
  return result.reason === "busy"
    ? jsonError(409, `Ya se está generando otro 3D (/${result.slug}). Espera a que termine.`)
    : jsonError(404, "Tour no encontrado");
}

/** DELETE — cancela la reconstrucción en curso. */
export async function DELETE(_request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  return cancelRecon(slug) ? new Response(null, { status: 202 }) : jsonError(409, "No hay ningún procesado en marcha");
}
