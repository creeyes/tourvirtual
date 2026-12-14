import type { z } from "zod";
import type {
  InfoHotspot as DbHotspot,
  NavLink as DbNavLink,
  Prisma,
  Room as DbRoom,
  Tour as DbTour,
} from "@prisma/client";
import {
  planCalibrationSchema,
  polygonSchema,
  spawnSchema,
  splatTransformSchema,
  viewpointSchema,
} from "./schemas";
import {
  RECON_QUALITIES,
  RECON_STAGES,
  type InfoHotspot,
  type NavLink,
  type ReconState,
  type Room,
  type Tour,
  type TourSummary,
  type Vec3,
} from "./types";

/** Convierte las filas de Prisma en los tipos de dominio (fechas a ISO y Json validado). */

function parseJson<T>(schema: z.ZodType<T>, value: Prisma.JsonValue | null): T | null {
  if (value === null) return null;
  const result = schema.safeParse(value);
  return result.success ? result.data : null;
}

const vec3Schema = viewpointSchema.shape.pos;

export function toTourSummary(t: DbTour): TourSummary {
  return {
    id: t.id,
    slug: t.slug,
    title: t.title,
    mode: t.mode,
    coverPath: t.coverPath,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export function toNavLink(l: DbNavLink): NavLink {
  return { id: l.id, fromRoomId: l.fromRoomId, toRoomId: l.toRoomId, x: l.x, y: l.y, arrow: l.arrow, label: l.label };
}

export function toHotspot(h: DbHotspot): InfoHotspot {
  return {
    id: h.id,
    tourId: h.tourId,
    roomId: h.roomId,
    title: h.title,
    body: h.body,
    imagePath: h.imagePath,
    icon: h.icon,
    x: h.x,
    y: h.y,
    position: parseJson<Vec3>(vec3Schema, h.position),
  };
}

type DbRoomFull = DbRoom & { linksFrom: DbNavLink[]; hotspots: DbHotspot[] };

export function toRoom(r: DbRoomFull): Room {
  return {
    id: r.id,
    tourId: r.tourId,
    name: r.name,
    order: r.order,
    narrationText: r.narrationText,
    narrationAudioPath: r.narrationAudioPath,
    autopilotNote: r.autopilotNote,
    planX: r.planX,
    planY: r.planY,
    photoPath: r.photoPath,
    photoWidth: r.photoWidth,
    photoHeight: r.photoHeight,
    thumbPath: r.thumbPath,
    polygon: parseJson(polygonSchema, r.polygon),
    viewpoint: parseJson(viewpointSchema, r.viewpoint),
    linksFrom: r.linksFrom.map(toNavLink),
    hotspots: r.hotspots.map(toHotspot),
  };
}

const includes = <T extends string>(list: readonly T[], value: string | null): value is T =>
  value !== null && (list as readonly string[]).includes(value);

export function toReconState(t: DbTour): ReconState {
  return {
    status: t.reconStatus,
    stage: includes(RECON_STAGES, t.reconStage) ? t.reconStage : null,
    progress: t.reconProgress,
    message: t.reconMessage,
    quality: includes(RECON_QUALITIES, t.reconQuality) ? t.reconQuality : null,
    startedAt: t.reconStartedAt?.toISOString() ?? null,
    finishedAt: t.reconFinishedAt?.toISOString() ?? null,
  };
}

export type DbTourFull = DbTour & { rooms: DbRoomFull[]; hotspots: DbHotspot[] };

export function toTour(t: DbTourFull): Tour {
  return {
    ...toTourSummary(t),
    floorplanPath: t.floorplanPath,
    autopilotSeconds: t.autopilotSeconds,
    voiceEnabled: t.voiceEnabled,
    splatPath: t.splatPath,
    transform: parseJson(splatTransformSchema, t.transform),
    planCalibration: parseJson(planCalibrationSchema, t.planCalibration),
    eyeHeight: t.eyeHeight,
    walkable: parseJson(polygonSchema, t.walkable),
    spawn: parseJson(spawnSchema, t.spawn),
    recon: toReconState(t),
    rooms: t.rooms.map(toRoom),
    hotspots: t.hotspots.map(toHotspot),
  };
}
