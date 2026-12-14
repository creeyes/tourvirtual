// Nivelación automática de una reconstrucción COLMAP: arriba = +Y, suelo en y = 0, escala en metros.
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Polygon2D, Spawn, SplatTransform, Vec3 } from "@/lib/types";

/** Altura típica del móvil al grabar caminando (m). Fija la escala de la escena. */
export const CAPTURE_HEIGHT = 1.5;

type Quat = [number, number, number, number]; // x, y, z, w (convención three.js)

export interface ColmapCamera {
  name: string;
  center: Vec3;
  up: Vec3;
  forward: Vec3;
}

export interface ColmapModel {
  cameras: ColmapCamera[];
  points: Vec3[];
}

export interface Alignment {
  transform: SplatTransform;
  spawn: Spawn;
  eyeHeight: number;
  walkable: Polygon2D;
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1e-12 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 1, 0];
}

function rotate(q: Quat, v: Vec3): Vec3 {
  const [qx, qy, qz, qw] = q;
  // v' = v + 2w(q×v) + 2 q×(q×v)
  const tx = 2 * (qy * v[2] - qz * v[1]);
  const ty = 2 * (qz * v[0] - qx * v[2]);
  const tz = 2 * (qx * v[1] - qy * v[0]);
  return [
    v[0] + qw * tx + (qy * tz - qz * ty),
    v[1] + qw * ty + (qz * tx - qx * tz),
    v[2] + qw * tz + (qx * ty - qy * tx),
  ];
}

/** Cuaternión que lleva el vector unitario `from` a +Y. */
function quatToUp(from: Vec3): Quat {
  const to: Vec3 = [0, 1, 0];
  const d = dot(from, to);
  if (d < -0.999999) return [1, 0, 0, 0]; // 180° alrededor de X
  const c = cross(from, to);
  const len = Math.hypot(c[0], c[1], c[2], 1 + d);
  return [c[0] / len, c[1] / len, c[2] / len, (1 + d) / len];
}

function percentile(sorted: Float64Array, p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[idx];
}

const sortedOf = (values: number[]): Float64Array => Float64Array.from(values).sort();
const round = (v: number, digits = 4): number => Number(v.toFixed(digits));

/** Cámara COLMAP: R (mundo→cámara) desde QW QX QY QZ; centro C = -Rᵀt; ejes y-abajo, z-delante. */
export function cameraFromColmap(name: string, q: [number, number, number, number], t: Vec3): ColmapCamera {
  const [w, x, y, z] = q;
  const r = [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
  const center: Vec3 = [
    -(r[0][0] * t[0] + r[1][0] * t[1] + r[2][0] * t[2]),
    -(r[0][1] * t[0] + r[1][1] * t[1] + r[2][1] * t[2]),
    -(r[0][2] * t[0] + r[1][2] * t[1] + r[2][2] * t[2]),
  ];
  return {
    name,
    center,
    up: [-r[1][0], -r[1][1], -r[1][2]],
    forward: [r[2][0], r[2][1], r[2][2]],
  };
}

/** Lee images.txt y points3D.txt de un modelo COLMAP en texto. */
export async function readColmapTextModel(dir: string): Promise<ColmapModel> {
  const [imagesTxt, pointsTxt] = await Promise.all([
    readFile(path.join(dir, "images.txt"), "utf8"),
    readFile(path.join(dir, "points3D.txt"), "utf8"),
  ]);

  const cameras: ColmapCamera[] = [];
  const imageLines = imagesTxt.split("\n");
  let i = 0;
  while (i < imageLines.length && (imageLines[i].startsWith("#") || imageLines[i].trim() === "")) i++;
  // Cada imagen ocupa 2 líneas (la segunda, con los puntos 2D, puede estar vacía).
  for (; i < imageLines.length; i += 2) {
    const parts = imageLines[i].trim().split(/\s+/);
    if (parts.length < 10) continue;
    const n = parts.slice(1, 8).map(Number);
    if (n.some((v) => !Number.isFinite(v))) continue;
    cameras.push(cameraFromColmap(parts.slice(9).join(" "), [n[0], n[1], n[2], n[3]], [n[4], n[5], n[6]]));
  }
  cameras.sort((a, b) => a.name.localeCompare(b.name));

  const points: Vec3[] = [];
  for (const line of pointsTxt.split("\n")) {
    if (line.startsWith("#")) continue;
    const parts = line.trim().split(/\s+/, 4);
    if (parts.length < 4) continue;
    const p: Vec3 = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
    if (p.every(Number.isFinite)) points.push(p);
  }
  return { cameras, points };
}

/** Calcula la transformación que nivela la escena y el punto de inicio del recorrido. */
export function computeAlignment(model: ColmapModel): Alignment {
  const { cameras, points } = model;
  if (cameras.length === 0) throw new Error("La reconstrucción no tiene cámaras");

  // 1. Arriba = media de los "arriba" de las cámaras (el móvil se sujeta derecho).
  const upSum: Vec3 = [0, 0, 0];
  for (const cam of cameras) {
    upSum[0] += cam.up[0];
    upSum[1] += cam.up[1];
    upSum[2] += cam.up[2];
  }
  const up = normalize(upSum);
  const q = quatToUp(up);

  // 2. Suelo = percentil bajo de las alturas de los puntos; escala por la altura de grabación.
  const camHeights = sortedOf(cameras.map((c) => dot(c.center, up)));
  const camMedian = percentile(camHeights, 0.5);
  const pointHeights = sortedOf(points.map((p) => dot(p, up)));
  let floor = points.length > 50 ? percentile(pointHeights, 0.05) : camMedian - CAPTURE_HEIGHT;
  let height = camMedian - floor;
  if (!(height > 1e-6)) {
    floor = camMedian - CAPTURE_HEIGHT;
    height = CAPTURE_HEIGHT;
  }
  const scale = CAPTURE_HEIGHT / height;

  // 3. Centrar horizontalmente en el recorrido de las cámaras.
  const rotatedCams = cameras.map((c) => rotate(q, c.center));
  const cx = rotatedCams.reduce((acc, c) => acc + c[0], 0) / rotatedCams.length;
  const cz = rotatedCams.reduce((acc, c) => acc + c[2], 0) / rotatedCams.length;
  const toWorld = (v: Vec3): Vec3 => {
    const r = rotate(q, v);
    return [(r[0] - cx) * scale, (r[1] - floor) * scale, (r[2] - cz) * scale];
  };

  // 4. Zona caminable: caja de los puntos (percentiles 3–97 %) ampliada con el recorrido grabado.
  const worldCams = cameras.map((c) => toWorld(c.center));
  const xs: number[] = [];
  const zs: number[] = [];
  for (const p of points) {
    const w = toWorld(p);
    if (w[1] > 0.1 && w[1] < 2.2) {
      xs.push(w[0]);
      zs.push(w[2]);
    }
  }
  const sx = sortedOf(xs);
  const sz = sortedOf(zs);
  const margin = 0.25;
  let minX = xs.length > 50 ? percentile(sx, 0.03) + margin : Infinity;
  let maxX = xs.length > 50 ? percentile(sx, 0.97) - margin : -Infinity;
  let minZ = zs.length > 50 ? percentile(sz, 0.03) + margin : Infinity;
  let maxZ = zs.length > 50 ? percentile(sz, 0.97) - margin : -Infinity;
  for (const c of worldCams) {
    minX = Math.min(minX, c[0] - 0.3);
    maxX = Math.max(maxX, c[0] + 0.3);
    minZ = Math.min(minZ, c[2] - 0.3);
    maxZ = Math.max(maxZ, c[2] + 0.3);
  }

  // 5. Inicio = primera cámara (primer fotograma del vídeo), mirando hacia donde miraba.
  const first = cameras[0];
  const startPos = toWorld(first.center);
  const fwd = rotate(q, first.forward);
  const yaw = Math.atan2(-fwd[0], -fwd[2]);

  return {
    transform: {
      position: [round(-cx * scale), round(-floor * scale), round(-cz * scale)],
      quaternion: [round(q[0], 6), round(q[1], 6), round(q[2], 6), round(q[3], 6)],
      scale: round(scale, 6),
    },
    spawn: { pos: [round(startPos[0], 3), CAPTURE_HEIGHT, round(startPos[2], 3)], yaw: round(yaw) },
    eyeHeight: CAPTURE_HEIGHT,
    walkable: [
      [round(minX, 3), round(minZ, 3)],
      [round(maxX, 3), round(minZ, 3)],
      [round(maxX, 3), round(maxZ, 3)],
      [round(minX, 3), round(maxZ, 3)],
    ],
  };
}
