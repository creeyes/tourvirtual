/** Rango de bytes inclusivo [start, end]. */
export interface ByteRange {
  start: number;
  end: number;
}

/**
 * Interpreta una cabecera Range de un solo rango («bytes=0-499», «bytes=500-», «bytes=-500»).
 * - null: no hay cabecera o no es de tipo bytes / tiene varios rangos → se sirve el archivo entero.
 * - "unsatisfiable": rango fuera del archivo → 416.
 */
export function parseRange(header: string | null, size: number): ByteRange | null | "unsatisfiable" {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, startStr, endStr] = match;
  if (startStr === "" && endStr === "") return null;

  if (startStr === "") {
    // sufijo: últimos N bytes
    const suffix = Number(endStr);
    if (suffix === 0 || size === 0) return "unsatisfiable";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(startStr);
  const end = endStr === "" ? size - 1 : Math.min(Number(endStr), size - 1);
  if (start >= size || start > end) return "unsatisfiable";
  return { start, end };
}
