import { z } from "zod";
import { ARROWS, TOUR_MODES } from "./types";

/** Esquemas Zod para todo lo que entra por la API. */

const vec2 = z.tuple([z.number(), z.number()]);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const percent = z.number().min(0).max(100);

export const tourModeSchema = z.enum(TOUR_MODES);
export const arrowSchema = z.enum(ARROWS);

export const polygonSchema = z.array(vec2).min(3);

export const splatTransformSchema = z.object({
  position: vec3,
  quaternion: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  scale: z.number().positive(),
});

const calibrationPairSchema = z.object({ px: vec2, world: vec2 });
export const planCalibrationSchema = z.tuple([calibrationPairSchema, calibrationPairSchema]);

export const spawnSchema = z.object({ pos: vec3, yaw: z.number() });
export const viewpointSchema = z.object({ pos: vec3, yaw: z.number(), pitch: z.number() });

const titleSchema = z.string().trim().min(1, "El título es obligatorio").max(120, "Máximo 120 caracteres");

/** POST /api/tours */
export const createTourSchema = z.object({
  title: titleSchema,
  mode: tourModeSchema.default("PHOTOS"),
});
export type CreateTourInput = z.infer<typeof createTourSchema>;

/**
 * PATCH /api/tours/[slug]. `mode` y `slug` son inmutables (strict: se rechazan).
 * Las rutas de archivos se fijan desde la subida, no desde aquí.
 */
export const updateTourSchema = z
  .object({
    title: titleSchema,
    autopilotSeconds: z.number().int().min(1).max(60),
    voiceEnabled: z.boolean(),
    eyeHeight: z.number().min(0.5).max(2.5),
    transform: splatTransformSchema.nullable(),
    planCalibration: planCalibrationSchema.nullable(),
    walkable: polygonSchema.nullable(),
    spawn: spawnSchema.nullable(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "No hay cambios" });
export type UpdateTourInput = z.infer<typeof updateTourSchema>;

/** Parámetro de ruta [slug]. */
export const slugParamSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);

/** Usado en fases siguientes (flechas / puntos sobre la foto). */
export const photoPointSchema = z.object({ x: percent, y: percent });

export const roomNameSchema = z.string().trim().min(1, "El nombre es obligatorio").max(80, "Máximo 80 caracteres");

/** POST /api/tours/[slug]/rooms */
export const createRoomSchema = z.object({
  name: roomNameSchema,
  order: z.number().int().min(0).optional(),
});

/** PATCH /api/tours/[slug]/rooms/[id] */
export const updateRoomSchema = z
  .object({
    name: roomNameSchema,
    order: z.number().int().min(0),
    planX: percent.nullable(),
    planY: percent.nullable(),
    narrationText: z.string().trim().max(2000).nullable(),
    autopilotNote: z.string().trim().max(300).nullable(),
    polygon: polygonSchema.nullable(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "No hay cambios" });

/** PATCH /api/tours/[slug]/rooms (guardado en lote de nombres, orden, plano y narración) */
export const bulkUpdateRoomsSchema = z.object({
  rooms: z
    .array(
      z.object({
        id: z.string().min(1),
        name: roomNameSchema,
        order: z.number().int().min(0),
        planX: percent.nullable().optional(),
        planY: percent.nullable().optional(),
        narrationText: z.string().trim().max(2000).nullable().optional(),
        autopilotNote: z.string().trim().max(300).nullable().optional(),
        polygon: polygonSchema.nullable().optional(),
      }),
    )
    .min(1),
});

/** POST /api/tours/[slug]/links */
export const createLinkSchema = z
  .object({
    fromRoomId: z.string().min(1),
    toRoomId: z.string().min(1),
    x: percent,
    y: percent,
    arrow: arrowSchema.default("STRAIGHT"),
    label: z.string().trim().max(60).nullable().optional(),
  })
  .refine((data) => data.fromRoomId !== data.toRoomId, {
    message: "La estancia de destino debe ser distinta",
  });

/** PATCH /api/tours/[slug]/links/[id] */
export const updateLinkSchema = z
  .object({
    toRoomId: z.string().min(1),
    x: percent,
    y: percent,
    arrow: arrowSchema,
    label: z.string().trim().max(60).nullable(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "No hay cambios" });

/** PUT /api/tours/[slug]/links (reemplaza las flechas del tour de forma atómica al pulsar Guardar) */
export const syncLinksSchema = z.object({
  links: z.array(createLinkSchema),
});

const hotspotTitleSchema = z.string().trim().min(1, "El título es obligatorio").max(100, "Máximo 100 caracteres");
const hotspotBodySchema = z.string().trim().max(1500).nullable().optional();
const hotspotImagePathSchema = z
  .string()
  .regex(/^tours\/[a-z0-9-]+\/hotspots\/[a-zA-Z0-9._-]+$/)
  .nullable()
  .optional();

/** POST /api/tours/[slug]/hotspots */
export const createHotspotSchema = z.object({
  roomId: z.string().min(1).nullable().optional(),
  title: hotspotTitleSchema,
  body: hotspotBodySchema,
  imagePath: hotspotImagePathSchema,
  icon: z.string().trim().min(1).max(32).default("info"),
  x: percent.nullable().optional(),
  y: percent.nullable().optional(),
  position: vec3.nullable().optional(),
});

/** PATCH /api/tours/[slug]/hotspots/[id] */
export const updateHotspotSchema = z
  .object({
    roomId: z.string().min(1).nullable(),
    title: hotspotTitleSchema,
    body: z.string().trim().max(1500).nullable(),
    imagePath: z
      .string()
      .regex(/^tours\/[a-z0-9-]+\/hotspots\/[a-zA-Z0-9._-]+$/)
      .nullable(),
    icon: z.string().trim().min(1).max(32),
    x: percent.nullable(),
    y: percent.nullable(),
    position: vec3.nullable(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "No hay cambios" });

/** PUT /api/tours/[slug]/hotspots (reemplaza los puntos de info del tour de forma atómica) */
export const syncHotspotsSchema = z.object({
  hotspots: z.array(createHotspotSchema),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type BulkUpdateRoomsInput = z.infer<typeof bulkUpdateRoomsSchema>;
export type CreateLinkInput = z.infer<typeof createLinkSchema>;
export type UpdateLinkInput = z.infer<typeof updateLinkSchema>;
export type SyncLinksInput = z.infer<typeof syncLinksSchema>;
export type CreateHotspotInput = z.infer<typeof createHotspotSchema>;
export type UpdateHotspotInput = z.infer<typeof updateHotspotSchema>;
export type SyncHotspotsInput = z.infer<typeof syncHotspotsSchema>;
