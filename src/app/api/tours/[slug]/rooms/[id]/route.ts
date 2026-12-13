import { jsonError, parseBody } from "@/lib/http";
import { deleteRoom, updateRoom } from "@/lib/rooms";
import { slugParamSchema, updateRoomSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ slug: string; id: string }> };

/** PATCH /api/tours/[slug]/rooms/[id] — renombra o cambia el orden de una estancia. */
export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const { slug, id } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success || !id) return jsonError(400, "Parámetros no válidos");

  const parsed = await parseBody(request, updateRoomSchema);
  if (!parsed.ok) return parsed.response;

  const room = await updateRoom(slug, id, parsed.data);
  return room ? Response.json(room) : jsonError(404, "Estancia no encontrada");
}

/** DELETE /api/tours/[slug]/rooms/[id] — borra la estancia y sus fotos del disco. */
export async function DELETE(_request: Request, ctx: Ctx): Promise<Response> {
  const { slug, id } = await ctx.params;
  if (!slugParamSchema.safeParse(slug).success || !id) return jsonError(400, "Parámetros no válidos");

  const deleted = await deleteRoom(slug, id);
  return deleted ? new Response(null, { status: 204 }) : jsonError(404, "Estancia no encontrada");
}
