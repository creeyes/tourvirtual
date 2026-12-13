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
  mode: tourModeSchema,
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
