import { createHotspot, syncTourHotspots } from "@/lib/hotspots";
import { jsonError, parseBody } from "@/lib/http";
import { createHotspotSchema, slugParamSchema, syncHotspotsSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ slug: string }> };

async function readSlug(ctx: Ctx): Promise<string | null> {
  const { slug } = await ctx.params;
  const parsed = slugParamSchema.safeParse(slug);
  return parsed.success ? parsed.data : null;
}

/** POST /api/tours/[slug]/hotspots — crea un punto de info. */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const parsed = await parseBody(request, createHotspotSchema);
  if (!parsed.ok) return parsed.response;

  const hotspot = await createHotspot(slug, parsed.data);
  return hotspot ? Response.json(hotspot, { status: 201 }) : jsonError(404, "Tour o estancia no encontrados");
}

/** PUT /api/tours/[slug]/hotspots — sincroniza todos los puntos de info del tour en bloque. */
export async function PUT(request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const parsed = await parseBody(request, syncHotspotsSchema);
  if (!parsed.ok) return parsed.response;

  const tour = await syncTourHotspots(slug, parsed.data);
  return tour ? Response.json(tour) : jsonError(404, "Tour o estancia no encontrados");
}
