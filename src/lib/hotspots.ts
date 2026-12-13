// Solo servidor: CRUD y sincronización de puntos de información (InfoHotspot).
import { Prisma } from "@prisma/client";
import { db } from "./db";
import type { CreateHotspotInput, SyncHotspotsInput, UpdateHotspotInput } from "./schemas";
import { toHotspot } from "./serialize";
import { deleteStorageFile } from "./storage";
import { getTour } from "./tours";
import type { InfoHotspot, Tour } from "./types";

function jsonOrNull<T>(value: T | null | undefined): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (value === undefined) return undefined;
  return value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);
}

export async function createHotspot(slug: string, input: CreateHotspotInput): Promise<InfoHotspot | null> {
  const tour = await db.tour.findUnique({ where: { slug }, select: { id: true } });
  if (!tour) return null;

  if (input.roomId) {
    const roomExists = await db.room.count({ where: { id: input.roomId, tourId: tour.id } });
    if (roomExists === 0) return null;
  }

  const created = await db.infoHotspot.create({
    data: {
      tourId: tour.id,
      roomId: input.roomId ?? null,
      title: input.title,
      body: input.body ?? null,
      imagePath: input.imagePath ?? null,
      icon: input.icon,
      x: input.x ?? null,
      y: input.y ?? null,
      position: jsonOrNull(input.position),
    },
  });
  return toHotspot(created);
}

export async function updateHotspot(
  slug: string,
  hotspotId: string,
  input: UpdateHotspotInput,
): Promise<InfoHotspot | null> {
  const tour = await db.tour.findUnique({ where: { slug }, select: { id: true } });
  if (!tour) return null;

  const existing = await db.infoHotspot.findFirst({ where: { id: hotspotId, tourId: tour.id } });
  if (!existing) return null;

  if (input.roomId) {
    const roomExists = await db.room.count({ where: { id: input.roomId, tourId: tour.id } });
    if (roomExists === 0) return null;
  }

  const updated = await db.infoHotspot.update({
    where: { id: hotspotId },
    data: {
      roomId: input.roomId,
      title: input.title,
      body: input.body,
      imagePath: input.imagePath,
      icon: input.icon,
      x: input.x,
      y: input.y,
      position: jsonOrNull(input.position),
    },
  });

  if (input.imagePath !== undefined && existing.imagePath && existing.imagePath !== input.imagePath) {
    await deleteStorageFile(existing.imagePath);
  }
  return toHotspot(updated);
}

export async function deleteHotspot(slug: string, hotspotId: string): Promise<boolean> {
  const tour = await db.tour.findUnique({ where: { slug }, select: { id: true } });
  if (!tour) return false;

  const existing = await db.infoHotspot.findFirst({ where: { id: hotspotId, tourId: tour.id } });
  if (!existing) return false;

  await db.infoHotspot.delete({ where: { id: hotspotId } });
  await deleteStorageFile(existing.imagePath);
  return true;
}

/** Reemplaza los puntos de info de un tour en bloque y limpia imágenes huérfanas de disco. */
export async function syncTourHotspots(slug: string, input: SyncHotspotsInput): Promise<Tour | null> {
  const tour = await db.tour.findUnique({ where: { slug }, select: { id: true } });
  if (!tour) return null;

  const roomIds = new Set(
    (await db.room.findMany({ where: { tourId: tour.id }, select: { id: true } })).map((r) => r.id),
  );
  for (const h of input.hotspots) {
    if (h.roomId && !roomIds.has(h.roomId)) return null;
  }

  const prevImages = (
    await db.infoHotspot.findMany({ where: { tourId: tour.id }, select: { imagePath: true } })
  )
    .map((h) => h.imagePath)
    .filter((p): p is string => Boolean(p));

  const nextImages = new Set(
    input.hotspots.map((h) => h.imagePath).filter((p): p is string => Boolean(p)),
  );

  await db.$transaction(async (tx) => {
    await tx.infoHotspot.deleteMany({ where: { tourId: tour.id } });
    for (const h of input.hotspots) {
      await tx.infoHotspot.create({
        data: {
          tourId: tour.id,
          roomId: h.roomId ?? null,
          title: h.title,
          body: h.body ?? null,
          imagePath: h.imagePath ?? null,
          icon: h.icon,
          x: h.x ?? null,
          y: h.y ?? null,
          position: jsonOrNull(h.position),
        },
      });
    }
  });

  const orphanImages = prevImages.filter((p) => !nextImages.has(p));
  await Promise.all(orphanImages.map((p) => deleteStorageFile(p)));

  return getTour(slug);
}
