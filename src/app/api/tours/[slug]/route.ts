import { jsonError, parseBody } from "@/lib/http";
import { cancelRecon } from "@/lib/recon/jobs";
import { slugParamSchema, updateTourSchema } from "@/lib/schemas";
import { deleteTour, getTour, updateTour } from "@/lib/tours";

type Ctx = { params: Promise<{ slug: string }> };

async function readSlug(ctx: Ctx): Promise<string | null> {
  const { slug } = await ctx.params;
  const parsed = slugParamSchema.safeParse(slug);
  return parsed.success ? parsed.data : null;
}

/** GET /api/tours/[slug] — tour completo (estancias, flechas y hotspots) en una petición. */
export async function GET(_request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const tour = await getTour(slug);
  return tour ? Response.json(tour) : jsonError(404, "Tour no encontrado");
}

/** PATCH /api/tours/[slug] — edita campos permitidos (mode y slug son inmutables). */
export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const parsed = await parseBody(request, updateTourSchema);
  if (!parsed.ok) return parsed.response;
  const tour = await updateTour(slug, parsed.data);
  return tour ? Response.json(tour) : jsonError(404, "Tour no encontrado");
}

/** DELETE /api/tours/[slug] — borra el tour y su carpeta en storage/. */
export async function DELETE(_request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  cancelRecon(slug);
  const deleted = await deleteTour(slug);
  return deleted ? new Response(null, { status: 204 }) : jsonError(404, "Tour no encontrado");
}
