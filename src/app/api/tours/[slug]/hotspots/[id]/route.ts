import { deleteHotspot, updateHotspot } from "@/lib/hotspots";
import { jsonError, parseBody } from "@/lib/http";
import { slugParamSchema, updateHotspotSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ slug: string; id: string }> };

/** PATCH /api/tours/[slug]/hotspots/[id] — edita un punto de info. */
export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const { slug, id } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success || !id) return jsonError(400, "Parámetros no válidos");

  const parsed = await parseBody(request, updateHotspotSchema);
  if (!parsed.ok) return parsed.response;

  const hotspot = await updateHotspot(slug, id, parsed.data);
  return hotspot ? Response.json(hotspot) : jsonError(404, "Punto de info no encontrado");
}

/** DELETE /api/tours/[slug]/hotspots/[id] — borra un punto de info y su imagen si tenía. */
export async function DELETE(_request: Request, ctx: Ctx): Promise<Response> {
  const { slug, id } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success || !id) return jsonError(400, "Parámetros no válidos");

  const deleted = await deleteHotspot(slug, id);
  return deleted ? new Response(null, { status: 204 }) : jsonError(404, "Punto de info no encontrado");
}
