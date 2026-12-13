/** URL pública de un archivo guardado en storage/ (ruta relativa como «tours/<slug>/photos/a.webp»). */
export function fileUrl(relativePath: string): string {
  return `/api/files/${relativePath.split("/").map(encodeURIComponent).join("/")}`;
}
