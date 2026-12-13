import { jsonError } from "@/lib/http";
import { mimeFromPath } from "@/lib/mime";
import { parseRange } from "@/lib/range";
import { openStorageStream, statStorageFile, UnsafePathError } from "@/lib/storage";

type Ctx = { params: Promise<{ path: string[] }> };

/** GET /api/files/<ruta> — sirve storage/ con Content-Type correcto y soporte de Range. */
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { path: segments } = await ctx.params;

  let file;
  try {
    file = await statStorageFile(segments);
  } catch (error) {
    if (error instanceof UnsafePathError) return jsonError(400, "Ruta no permitida");
    throw error;
  }
  if (!file) return jsonError(404, "Archivo no encontrado");

  const baseHeaders: Record<string, string> = {
    "Content-Type": mimeFromPath(file.absolute),
    "Accept-Ranges": "bytes",
    "Last-Modified": file.mtime.toUTCString(),
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
  };

  const range = parseRange(request.headers.get("range"), file.size);
  if (range === "unsatisfiable") {
    return new Response(null, { status: 416, headers: { ...baseHeaders, "Content-Range": `bytes */${file.size}` } });
  }

  if (range) {
    return new Response(openStorageStream(file.absolute, range.start, range.end), {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Length": String(range.end - range.start + 1),
        "Content-Range": `bytes ${range.start}-${range.end}/${file.size}`,
      },
    });
  }

  return new Response(openStorageStream(file.absolute), {
    status: 200,
    headers: { ...baseHeaders, "Content-Length": String(file.size) },
  });
}
