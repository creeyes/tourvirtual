/** Genera un slug legible: «Ático Peñíscola» → «atico-peniscola». */
export function slugify(input: string): string {
  const slug = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || "tour";
}

/**
 * Devuelve un slug único añadiendo «-2», «-3»… si ya existe.
 * `exists` consulta la persistencia (inyectado para mantener el módulo puro).
 */
export async function uniqueSlug(
  title: string,
  exists: (slug: string) => Promise<boolean>,
): Promise<string> {
  const base = slugify(title);
  let candidate = base;
  for (let n = 2; await exists(candidate); n++) {
    candidate = `${base}-${n}`;
  }
  return candidate;
}
