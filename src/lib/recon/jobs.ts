// Solo servidor: cola de reconstrucciones 3D (una a la vez: usan toda la GPU del Mac).
import { appendFile, readFile } from "node:fs/promises";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { deleteStorageFile, resolveStoragePath } from "@/lib/storage";
import type { ReconQuality, ReconStage } from "@/lib/types";
import { CancelledError, ProcessError } from "./process";
import { ReconError, runPipeline, STAGE_RANGE } from "./pipeline";

interface Job {
  slug: string;
  controller: AbortController;
  logTail: string[];
}

const LOG_TAIL = 40;
const DB_THROTTLE_MS = 1500;

// globalThis: la recarga en caliente de desarrollo no debe perder los procesos en marcha.
const globalJobs = globalThis as unknown as { __reconJobs?: Map<string, Job> };
const jobs: Map<string, Job> = (globalJobs.__reconJobs ??= new Map());

const logPath = (slug: string): string => resolveStoragePath(["tours", slug, "recon.log"]);

export const isReconRunning = (slug: string): boolean => jobs.has(slug);

export function runningReconSlug(): string | null {
  return jobs.keys().next().value ?? null;
}

/** Últimas líneas del registro: de memoria si está en marcha, si no del archivo. */
export async function getReconLogTail(slug: string): Promise<string[]> {
  const job = jobs.get(slug);
  if (job) return [...job.logTail];
  const text = await readFile(logPath(slug), "utf8").catch(() => "");
  return text.split("\n").filter(Boolean).slice(-LOG_TAIL);
}

/** Si el servidor se reinició a mitad, la BD dice RUNNING pero no hay proceso: se marca como error. */
export async function reconcileReconStatus(slug: string): Promise<void> {
  if (jobs.has(slug)) return;
  await db.tour.updateMany({
    where: { slug, reconStatus: "RUNNING" },
    data: {
      reconStatus: "ERROR",
      reconMessage: "El procesado se interrumpió (se cerró el servidor). Vuelve a generarlo.",
      reconFinishedAt: new Date(),
    },
  });
}

export type StartResult = { ok: true } | { ok: false; reason: "busy"; slug: string } | { ok: false; reason: "not_found" };

export async function startRecon(slug: string, quality: ReconQuality): Promise<StartResult> {
  const busy = runningReconSlug();
  if (busy) return { ok: false, reason: "busy", slug: busy };

  const tour = await db.tour.findUnique({ where: { slug }, select: { id: true } });
  if (!tour) return { ok: false, reason: "not_found" };

  const job: Job = { slug, controller: new AbortController(), logTail: [] };
  jobs.set(slug, job);

  await db.tour.update({
    where: { slug },
    data: {
      reconStatus: "RUNNING",
      reconStage: "frames",
      reconProgress: 0,
      reconMessage: null,
      reconQuality: quality,
      reconStartedAt: new Date(),
      reconFinishedAt: null,
    },
  });
  await appendFile(logPath(slug), `\n=== ${new Date().toISOString()} · calidad ${quality} ===\n`).catch(() => undefined);

  void execute(job, quality);
  return { ok: true };
}

export function cancelRecon(slug: string): boolean {
  const job = jobs.get(slug);
  if (!job) return false;
  job.controller.abort();
  return true;
}

async function execute(job: Job, quality: ReconQuality): Promise<void> {
  const { slug } = job;
  let lastStage: ReconStage | null = null;
  let lastProgress = -1;
  let lastWrite = 0;
  let pendingLog = "";

  const flushLog = () => {
    if (!pendingLog) return;
    const chunk = pendingLog;
    pendingLog = "";
    void appendFile(logPath(slug), chunk).catch(() => undefined);
  };

  const report = (stage: ReconStage, fraction: number) => {
    const [from, to] = STAGE_RANGE[stage];
    const progress = Math.round(from + (to - from) * Math.min(1, Math.max(0, fraction)));
    const now = Date.now();
    const stageChanged = stage !== lastStage;
    if (!stageChanged && (progress === lastProgress || now - lastWrite < DB_THROTTLE_MS)) return;
    lastStage = stage;
    lastProgress = progress;
    lastWrite = now;
    flushLog();
    void db.tour
      .updateMany({ where: { slug, reconStatus: "RUNNING" }, data: { reconStage: stage, reconProgress: progress } })
      .catch(() => undefined);
  };

  const log = (line: string) => {
    job.logTail.push(line);
    if (job.logTail.length > LOG_TAIL) job.logTail.shift();
    pendingLog += `${line}\n`;
    if (pendingLog.length > 8192) flushLog();
  };

  try {
    const result = await runPipeline({ slug, quality, signal: job.controller.signal, report, log });
    const previous = await db.tour.findUnique({ where: { slug }, select: { splatPath: true, coverPath: true } });
    await db.tour.update({
      where: { slug },
      data: {
        splatPath: result.splatPath,
        coverPath: result.coverPath,
        transform: result.alignment.transform as unknown as Prisma.InputJsonValue,
        spawn: result.alignment.spawn as unknown as Prisma.InputJsonValue,
        eyeHeight: result.alignment.eyeHeight,
        walkable: result.alignment.walkable,
        reconStatus: "DONE",
        reconStage: "export",
        reconProgress: 100,
        reconMessage: result.warning,
        reconFinishedAt: new Date(),
      },
    });
    if (previous?.splatPath && previous.splatPath !== result.splatPath) await deleteStorageFile(previous.splatPath);
    if (previous?.coverPath && previous.coverPath !== result.coverPath) await deleteStorageFile(previous.coverPath);
    log("✔ Reconstrucción terminada");
  } catch (error) {
    const cancelled = error instanceof CancelledError;
    const message = cancelled
      ? "Cancelado."
      : error instanceof ReconError
        ? error.message
        : error instanceof ProcessError
          ? `${error.message}. Mira el registro para más detalles.`
          : "Error inesperado al generar el 3D. Mira el registro para más detalles.";
    if (!cancelled) {
      console.error(`[recon ${slug}]`, error);
      log(`✖ ${error instanceof Error ? error.message : String(error)}`);
    }
    await db.tour
      .updateMany({
        where: { slug },
        data: { reconStatus: cancelled ? "CANCELLED" : "ERROR", reconMessage: message, reconFinishedAt: new Date() },
      })
      .catch(() => undefined);
  } finally {
    flushLog();
    jobs.delete(slug);
  }
}
