/**
 * Conversión entre coordenadas de pantalla (px, como clientX/clientY) y coordenadas
 * de la foto en % (0–100). Compartido por el editor y el visor del modo FOTOS.
 *
 * `rect` es SIEMPRE el rectángulo del elemento de la imagen (o de su contenedor con el
 * aspect-ratio exacto de la foto), obtenido con getBoundingClientRect(): nunca el de la pantalla.
 */

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Punto sobre la foto en porcentaje (0–100). */
export interface ImagePoint {
  x: number;
  y: number;
}

/** Subconjunto de DOMRect necesario (permite usarlo en tests sin DOM). */
export interface ImageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** % de la foto → px de pantalla. */
export function imageToScreen(point: ImagePoint, rect: ImageRect): ScreenPoint {
  return {
    x: rect.left + (point.x / 100) * rect.width,
    y: rect.top + (point.y / 100) * rect.height,
  };
}

/**
 * px de pantalla → % de la foto. Devuelve null si el rect no tiene tamaño.
 * Con `clampToImage` (por defecto) el resultado se limita a 0–100.
 */
export function screenToImage(
  point: ScreenPoint,
  rect: ImageRect,
  clampToImage = true,
): ImagePoint | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = ((point.x - rect.left) / rect.width) * 100;
  const y = ((point.y - rect.top) / rect.height) * 100;
  return clampToImage ? { x: clamp(x, 0, 100), y: clamp(y, 0, 100) } : { x, y };
}

/** Indica si un punto de pantalla cae dentro del rect de la imagen. */
export function isInsideImage(point: ScreenPoint, rect: ImageRect): boolean {
  return (
    point.x >= rect.left &&
    point.x <= rect.left + rect.width &&
    point.y >= rect.top &&
    point.y <= rect.top + rect.height
  );
}
