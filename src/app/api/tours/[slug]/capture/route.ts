import { rm } from "node:fs/promises";
import path from "node:path";
import { jsonError } from "@/lib/http";
import { captureDir, captureKindFromName, clearCapture } from "@/lib/recon/capture";
import { isReconRunning } from "@/lib/recon/jobs";
import { slugParamSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ slug: string }> };

const NAME_RE = /^[a-zA-Z0-9_-]+\.[a-z0-9]+$/;

/** DELETE ?name=<archivo> — borra un archivo de captura; sin name, borra todo el material. */
export async function DELETE(request: Request, ctx: Ctx): Promise<Response> {
  const { slug } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success) return jsonError(400, "Slug no válido");
  if (isReconRunning(slug)) return jsonError(409, "No se puede borrar material mientras se genera el 3D");

  const name = new URL(request.url).searchParams.get("name");
  if (name === null) {
    await clearCapture(slug);
    return new Response(null, { status: 204 });
  }
  if (!NAME_RE.test(name) || !captureKindFromName(name)) return jsonError(400, "Nombre de archivo no válido");
  await rm(path.join(captureDir(slug), name), { force: true });
  return new Response(null, { status: 204 });
}
