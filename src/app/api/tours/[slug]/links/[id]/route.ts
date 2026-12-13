import { jsonError, parseBody } from "@/lib/http";
import { deleteLink, updateLink } from "@/lib/rooms";
import { slugParamSchema, updateLinkSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ slug: string; id: string }> };

/** PATCH /api/tours/[slug]/links/[id] — edita o mueve una flecha. */
export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const { slug, id } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success || !id) return jsonError(400, "Parámetros no válidos");

  const parsed = await parseBody(request, updateLinkSchema);
  if (!parsed.ok) return parsed.response;

  const link = await updateLink(slug, id, parsed.data);
  return link ? Response.json(link) : jsonError(404, "Flecha no encontrada");
}

/** DELETE /api/tours/[slug]/links/[id] — borra una flecha. */
export async function DELETE(_request: Request, ctx: Ctx): Promise<Response> {
  const { slug, id } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success || !id) return jsonError(400, "Parámetros no válidos");

  const deleted = await deleteLink(slug, id);
  return deleted ? new Response(null, { status: 204 }) : jsonError(404, "Flecha no encontrada");
}
