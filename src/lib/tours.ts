// Solo servidor: acceso a datos de tours.
import { Prisma } from "@prisma/client";
import { db } from "./db";
import type { CreateTourInput, UpdateTourInput } from "./schemas";
import { toTour, toTourSummary } from "./serialize";
import { uniqueSlug } from "./slug";
import { deleteTourDir } from "./storage";
import type { Tour, TourSummary } from "./types";

/** Include único para traer el tour completo en una sola consulta. */
const fullInclude = {
  rooms: {
    orderBy: { order: "asc" },
    include: { linksFrom: true, hotspots: true },
  },
  hotspots: true,
} satisfies Prisma.TourInclude;

export async function listTours(): Promise<TourSummary[]> {
  const rows = await db.tour.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map(toTourSummary);
}

export async function getTour(slug: string): Promise<Tour | null> {
  const row = await db.tour.findUnique({ where: { slug }, include: fullInclude });
  return row ? toTour(row) : null;
}

export async function getTourSummary(slug: string): Promise<TourSummary | null> {
  const row = await db.tour.findUnique({ where: { slug } });
  return row ? toTourSummary(row) : null;
}

const slugExists = async (slug: string): Promise<boolean> =>
  (await db.tour.count({ where: { slug } })) > 0;

export async function createTour(input: CreateTourInput): Promise<TourSummary> {
  // Reintenta si dos peticiones simultáneas eligen el mismo slug (P2002 = unique).
  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = await uniqueSlug(input.title, slugExists);
    try {
      const row = await db.tour.create({ data: { slug, title: input.title, mode: input.mode } });
      return toTourSummary(row);
    } catch (error) {
      const isUnique = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (!isUnique) throw error;
    }
  }
  throw new Error("No se pudo generar un slug único");
}

/** null en un campo Json se guarda como NULL de base de datos. */
function jsonOrNull<T>(value: T | null | undefined): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (value === undefined) return undefined;
  return value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);
}

export async function updateTour(slug: string, input: UpdateTourInput): Promise<Tour | null> {
  const exists = await slugExists(slug);
  if (!exists) return null;
  await db.tour.update({
    where: { slug },
    data: {
      title: input.title,
      autopilotSeconds: input.autopilotSeconds,
      voiceEnabled: input.voiceEnabled,
      eyeHeight: input.eyeHeight,
      transform: jsonOrNull(input.transform),
      planCalibration: jsonOrNull(input.planCalibration),
      walkable: jsonOrNull(input.walkable),
      spawn: jsonOrNull(input.spawn),
    },
  });
  return getTour(slug);
}

/** Borra el tour (cascada en BD) y su carpeta en storage/. Devuelve false si no existía. */
export async function deleteTour(slug: string): Promise<boolean> {
  const { count } = await db.tour.deleteMany({ where: { slug } });
  await deleteTourDir(slug);
  return count > 0;
}
