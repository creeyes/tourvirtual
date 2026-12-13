import { jsonError, parseBody } from "@/lib/http";
import { createLink, syncTourLinks } from "@/lib/rooms";
import { createLinkSchema, slugParamSchema, syncLinksSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ slug: string }> };

async function readSlug(ctx: Ctx): Promise<string | null> {
  const { slug } = await ctx.params;
  const parsed = slugParamSchema.safeParse(slug);
  return parsed.success ? parsed.data : null;
}

/** POST /api/tours/[slug]/links — crea una flecha de paso. */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const parsed = await parseBody(request, createLinkSchema);
  if (!parsed.ok) return parsed.response;

  const link = await createLink(slug, parsed.data);
  return link ? Response.json(link, { status: 201 }) : jsonError(404, "Tour o estancia no encontrados");
}

/** PUT /api/tours/[slug]/links — sincroniza todas las flechas del tour en una transacción. */
export async function PUT(request: Request, ctx: Ctx): Promise<Response> {
  const slug = await readSlug(ctx);
  if (!slug) return jsonError(400, "Slug no válido");
  const parsed = await parseBody(request, syncLinksSchema);
  if (!parsed.ok) return parsed.response;

  const tour = await syncTourLinks(slug, parsed.data);
  return tour ? Response.json(tour) : jsonError(404, "Tour o estancia no encontrados");
}
