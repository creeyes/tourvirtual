import type { z } from "zod";

/** Utilidades para las API Routes. */

export function jsonError(status: number, error: string, details?: unknown): Response {
  return Response.json(details === undefined ? { error } : { error, details }, { status });
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; response: Response };

/** Lee el body JSON y lo valida con Zod. */
export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<ParseResult<T>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, response: jsonError(400, "JSON no válido") };
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    return { ok: false, response: jsonError(400, "Datos no válidos", result.error.issues) };
  }
  return { ok: true, data: result.data };
}
