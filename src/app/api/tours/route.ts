import { connection } from "next/server";
import { jsonError, parseBody } from "@/lib/http";
import { createTourSchema } from "@/lib/schemas";
import { createTour, listTours } from "@/lib/tours";

/** GET /api/tours — lista para la Home. */
export async function GET(): Promise<Response> {
  await connection(); // siempre dinámico: datos locales que cambian
  return Response.json(await listTours());
}

/** POST /api/tours — crea un tour { title, mode }. */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseBody(request, createTourSchema);
  if (!parsed.ok) return parsed.response;
  try {
    const tour = await createTour(parsed.data);
    return Response.json(tour, { status: 201 });
  } catch (error) {
    console.error("[POST /api/tours]", error);
    return jsonError(500, "No se pudo crear el tour");
  }
}
