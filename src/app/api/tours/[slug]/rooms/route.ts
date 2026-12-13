import { jsonError, parseBody } from "@/lib/http";
import { bulkUpdateRooms, createEmptyRoom } from "@/lib/rooms";
import { bulkUpdateRoomsSchema, createRoomSchema, slugParamSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ slug: string }> };

async function readSlug(ctx: Ctx): Promise<string | null> {
  const { slug } = await ctx.params;
  const parsed = slugParamSchema.safeParse(slug);
  return parsed.success ? parsed.data : null;
}

/** POST /api/tours/[slug]/rooms — crea una estancia vacía. */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const parsed = await parseBody(request, createRoomSchema);
  if (!parsed.ok) return parsed.response;

  const room = await createEmptyRoom(slug, parsed.data);
  return room ? Response.json(room, { status: 201 }) : jsonError(404, "Tour no encontrado");
}

/** PATCH /api/tours/[slug]/rooms — guarda nombres y orden de todas las estancias en bloque. */
export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const parsed = await parseBody(request, bulkUpdateRoomsSchema);
  if (!parsed.ok) return parsed.response;

  const tour = await bulkUpdateRooms(slug, parsed.data);
  return tour ? Response.json(tour) : jsonError(404, "Tour o estancia no encontrados");
}
