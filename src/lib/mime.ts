/** Content-Type por extensión para los archivos de storage/. */
const MIME_BY_EXT: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
  heic: "image/heic",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/mp4",
  json: "application/json",
  pdf: "application/pdf",
  // Gaussian Splatting: binarios
  spz: "application/octet-stream",
  ply: "application/octet-stream",
  splat: "application/octet-stream",
  ksplat: "application/octet-stream",
  sog: "application/octet-stream",
};

export function mimeFromPath(filePath: string): string {
  const dot = filePath.lastIndexOf(".");
  const ext = dot >= 0 ? filePath.slice(dot + 1).toLowerCase() : "";
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}
