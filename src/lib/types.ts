/**
 * Tipos de dominio compartidos por el cliente y el servidor.
 * Se mantienen independientes de Prisma para poder importarlos en componentes cliente.
 */

export const TOUR_MODES = ["PHOTOS", "SPLAT"] as const;
export type TourMode = (typeof TOUR_MODES)[number];

export const ARROWS = ["STRAIGHT", "LEFT", "RIGHT", "UP", "DOWN"] as const;
export type Arrow = (typeof ARROWS)[number];

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

/** Polígono en el plano XZ del mundo 3D: [[x, z], ...] */
export type Polygon2D = Vec2[];

export interface SplatTransform {
  position: Vec3;
  quaternion: [number, number, number, number];
  scale: number;
}

export interface CalibrationPair {
  px: Vec2;
  world: Vec2;
}

export type PlanCalibration = [CalibrationPair, CalibrationPair];

export interface Spawn {
  pos: Vec3;
  yaw: number;
}

export interface Viewpoint {
  pos: Vec3;
  yaw: number;
  pitch: number;
}

/** Resumen de un tour para la Home. */
export interface TourSummary {
  id: string;
  slug: string;
  title: string;
  mode: TourMode;
  coverPath: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NavLink {
  id: string;
  fromRoomId: string;
  toRoomId: string;
  x: number;
  y: number;
  arrow: Arrow;
  label: string | null;
}

export interface InfoHotspot {
  id: string;
  tourId: string;
  roomId: string | null;
  title: string;
  body: string | null;
  imagePath: string | null;
  icon: string;
  x: number | null;
  y: number | null;
  position: Vec3 | null;
}

export interface Room {
  id: string;
  tourId: string;
  name: string;
  order: number;
  narrationText: string | null;
  narrationAudioPath: string | null;
  autopilotNote: string | null;
  planX: number | null;
  planY: number | null;
  photoPath: string | null;
  photoWidth: number | null;
  photoHeight: number | null;
  thumbPath: string | null;
  polygon: Polygon2D | null;
  viewpoint: Viewpoint | null;
  linksFrom: NavLink[];
  hotspots: InfoHotspot[];
}

/** Tour completo (una sola petición para el visor). */
export interface Tour extends TourSummary {
  floorplanPath: string | null;
  autopilotSeconds: number;
  voiceEnabled: boolean;
  splatPath: string | null;
  transform: SplatTransform | null;
  planCalibration: PlanCalibration | null;
  eyeHeight: number;
  walkable: Polygon2D | null;
  spawn: Spawn | null;
  rooms: Room[];
  hotspots: InfoHotspot[];
}

export const MODE_LABEL: Record<TourMode, string> = {
  PHOTOS: "📷 FOTOS",
  SPLAT: "🎥 VÍDEO 3D",
};
