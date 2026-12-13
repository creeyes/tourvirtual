import { PrismaClient } from "@prisma/client";

/**
 * Cliente Prisma único. En desarrollo, la recarga en caliente re-evalúa los módulos,
 * así que se guarda en globalThis para no abrir una conexión nueva en cada cambio.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db: PrismaClient = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
