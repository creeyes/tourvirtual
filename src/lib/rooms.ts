// Solo servidor: CRUD de estancias (Room) y flechas de paso (NavLink).
import { Prisma } from "@prisma/client";
import { db } from "./db";
import type {
  BulkUpdateRoomsInput,
  CreateLinkInput,
  CreateRoomInput,
  SyncLinksInput,
  UpdateLinkInput,
  UpdateRoomInput,
} from "./schemas";
import { toNavLink, toRoom } from "./serialize";
import { deleteStorageFile } from "./storage";
import { getTour } from "./tours";
import type { NavLink, Room, Tour } from "./types";

async function findTourId(slug: string): Promise<{ id: string; coverPath: string | null } | null> {
  return db.tour.findUnique({ where: { slug }, select: { id: true, coverPath: true } });
}

export interface CreatePhotoRoomData {
  name: string;
  photoPath: string;
  thumbPath: string;
  photoWidth: number;
  photoHeight: number;
}

/** Crea una estancia con foto procesada y la asigna como portada si el tour aún no tiene. */
export async function createPhotoRoom(slug: string, data: CreatePhotoRoomData): Promise<Room | null> {
  const tour = await findTourId(slug);
  if (!tour) return null;

  const last = await db.room.findFirst({
    where: { tourId: tour.id },
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const nextOrder = (last?.order ?? -1) + 1;

  const created = await db.$transaction(async (tx) => {
    const room = await tx.room.create({
      data: {
        tourId: tour.id,
        name: data.name,
        order: nextOrder,
        photoPath: data.photoPath,
        thumbPath: data.thumbPath,
        photoWidth: data.photoWidth,
        photoHeight: data.photoHeight,
      },
      include: { linksFrom: true, hotspots: true },
    });

    if (!tour.coverPath) {
      await tx.tour.update({
        where: { id: tour.id },
        data: { coverPath: data.photoPath },
      });
    }
    return room;
  });

  return toRoom(created);
}

export async function createEmptyRoom(slug: string, input: CreateRoomInput): Promise<Room | null> {
  const tour = await findTourId(slug);
  if (!tour) return null;

  const last = await db.room.findFirst({
    where: { tourId: tour.id },
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const order = input.order ?? (last?.order ?? -1) + 1;

  const room = await db.room.create({
    data: { tourId: tour.id, name: input.name, order },
    include: { linksFrom: true, hotspots: true },
  });
  return toRoom(room);
}

function jsonOrNull<T>(value: T | null | undefined): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (value === undefined) return undefined;
  return value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);
}

export async function updateRoom(slug: string, roomId: string, input: UpdateRoomInput): Promise<Room | null> {
  const tour = await findTourId(slug);
  if (!tour) return null;

  const existing = await db.room.findFirst({ where: { id: roomId, tourId: tour.id } });
  if (!existing) return null;

  const updated = await db.room.update({
    where: { id: roomId },
    data: {
      name: input.name,
      order: input.order,
      planX: input.planX,
      planY: input.planY,
      narrationText: input.narrationText,
      autopilotNote: input.autopilotNote,
      polygon: jsonOrNull(input.polygon),
    },
    include: { linksFrom: true, hotspots: true },
  });
  return toRoom(updated);
}

/** Actualiza nombres y orden de las estancias del tour en una transacción. */
export async function bulkUpdateRooms(slug: string, input: BulkUpdateRoomsInput): Promise<Tour | null> {
  const tour = await findTourId(slug);
  if (!tour) return null;

  const existingIds = new Set(
    (await db.room.findMany({ where: { tourId: tour.id }, select: { id: true } })).map((r) => r.id),
  );
  if (input.rooms.some((r) => !existingIds.has(r.id))) {
    return null;
  }

  await db.$transaction(
    input.rooms.map((r) =>
      db.room.update({
        where: { id: r.id },
        data: {
          name: r.name,
          order: r.order,
          planX: r.planX,
          planY: r.planY,
          narrationText: r.narrationText,
          autopilotNote: r.autopilotNote,
          polygon: jsonOrNull(r.polygon),
        },
      }),
    ),
  );
  return getTour(slug);
}

/** Borra una estancia, sus archivos en disco y reasigna la portada si correspondía a esa foto. */
export async function deleteRoom(slug: string, roomId: string): Promise<boolean> {
  const tour = await findTourId(slug);
  if (!tour) return false;

  const room = await db.room.findFirst({ where: { id: roomId, tourId: tour.id } });
  if (!room) return false;

  await db.$transaction(async (tx) => {
    await tx.room.delete({ where: { id: roomId } });
    if (tour.coverPath && (tour.coverPath === room.photoPath || tour.coverPath === room.thumbPath)) {
      const next = await tx.room.findFirst({
        where: { tourId: tour.id, photoPath: { not: null } },
        orderBy: { order: "asc" },
        select: { photoPath: true },
      });
      await tx.tour.update({
        where: { id: tour.id },
        data: { coverPath: next?.photoPath ?? null },
      });
    }
  });

  await Promise.all([
    deleteStorageFile(room.photoPath),
    deleteStorageFile(room.thumbPath),
    deleteStorageFile(room.narrationAudioPath),
  ]);
  return true;
}

export async function createLink(slug: string, input: CreateLinkInput): Promise<NavLink | null> {
  const tour = await findTourId(slug);
  if (!tour) return null;

  const count = await db.room.count({
    where: { tourId: tour.id, id: { in: [input.fromRoomId, input.toRoomId] } },
  });
  if (count !== 2) return null;

  const created = await db.navLink.create({
    data: {
      fromRoomId: input.fromRoomId,
      toRoomId: input.toRoomId,
      x: input.x,
      y: input.y,
      arrow: input.arrow,
      label: input.label ?? null,
    },
  });
  return toNavLink(created);
}

export async function updateLink(slug: string, linkId: string, input: UpdateLinkInput): Promise<NavLink | null> {
  const tour = await findTourId(slug);
  if (!tour) return null;

  const existing = await db.navLink.findFirst({
    where: { id: linkId, from: { tourId: tour.id } },
  });
  if (!existing) return null;

  if (input.toRoomId) {
    if (input.toRoomId === existing.fromRoomId) return null;
    const targetExists = await db.room.count({ where: { id: input.toRoomId, tourId: tour.id } });
    if (targetExists === 0) return null;
  }

  const updated = await db.navLink.update({
    where: { id: linkId },
    data: {
      toRoomId: input.toRoomId,
      x: input.x,
      y: input.y,
      arrow: input.arrow,
      label: input.label,
    },
  });
  return toNavLink(updated);
}

export async function deleteLink(slug: string, linkId: string): Promise<boolean> {
  const tour = await findTourId(slug);
  if (!tour) return false;

  const { count } = await db.navLink.deleteMany({
    where: { id: linkId, from: { tourId: tour.id } },
  });
  return count > 0;
}

/** Reemplaza las flechas de un tour en una sola transacción (para el botón Guardar del editor). */
export async function syncTourLinks(slug: string, input: SyncLinksInput): Promise<Tour | null> {
  const tour = await findTourId(slug);
  if (!tour) return null;

  const roomIds = new Set(
    (await db.room.findMany({ where: { tourId: tour.id }, select: { id: true } })).map((r) => r.id),
  );
  for (const link of input.links) {
    if (!roomIds.has(link.fromRoomId) || !roomIds.has(link.toRoomId)) {
      return null;
    }
  }

  await db.$transaction(async (tx) => {
    await tx.navLink.deleteMany({ where: { from: { tourId: tour.id } } });
    if (input.links.length > 0) {
      await tx.navLink.createMany({
        data: input.links.map((l) => ({
          fromRoomId: l.fromRoomId,
          toRoomId: l.toRoomId,
          x: l.x,
          y: l.y,
          arrow: l.arrow,
          label: l.label ?? null,
        })),
      });
    }
  });

  return getTour(slug);
}
