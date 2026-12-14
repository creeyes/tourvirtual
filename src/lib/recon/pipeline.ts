// Solo servidor: vídeo/fotos → fotogramas → COLMAP → nivelación → Brush → SPZ.
import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { resolveStoragePath, saveTourFile, tourRelativePath } from "@/lib/storage";
import type { CaptureFile, ReconQuality, ReconStage } from "@/lib/types";
import { computeAlignment, readColmapTextModel, type Alignment, type ColmapModel } from "./align";
import { captureDir, listCapture } from "./capture";
import { mapLimit, runProcess } from "./process";
import { findTool, type ToolName } from "./tools";

interface Preset {
  targetFrames: number;
  maxResolution: number;
  colmapQuality: "medium" | "high";
  trainIters: number;
  shDegree: number;
  maxSplats: number;
}

const PRESETS: Record<ReconQuality, Preset> = {
  fast: { targetFrames: 140, maxResolution: 1280, colmapQuality: "medium", trainIters: 8000, shDegree: 1, maxSplats: 900_000 },
  high: { targetFrames: 240, maxResolution: 1920, colmapQuality: "high", trainIters: 30000, shDegree: 2, maxSplats: 2_000_000 },
};

/** Rango de progreso global (0–100) de cada etapa. */
const STAGE_RANGE: Record<ReconStage, [number, number]> = {
  frames: [0, 10],
  colmap: [10, 40],
  align: [40, 42],
  train: [42, 96],
  export: [96, 100],
};

const MIN_IMAGES = 20;
/** Se extraen N candidatos por fotograma final y se queda el más nítido. */
const SHARPNESS_CANDIDATES = 3;
const EXPORT_STEPS = 5;

export interface PipelineContext {
  slug: string;
  quality: ReconQuality;
  signal: AbortSignal;
  report: (stage: ReconStage, stageFraction: number) => void;
  log: (line: string) => void;
}

export interface PipelineResult {
  splatPath: string;
  coverPath: string;
  alignment: Alignment;
  warning: string | null;
}

export class ReconError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReconError";
  }
}

async function requireTool(name: ToolName): Promise<string> {
  const bin = await findTool(name);
  if (!bin) throw new ReconError(`Falta «${name}». Ejecuta «npm run setup:3d» en el Mac y reinicia el servidor.`);
  return bin;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Escala que deja el lado largo en `max` sin ampliar (filtro de ffmpeg). */
const ffmpegScale = (max: number): string =>
  `scale='if(gte(iw,ih),min(${max},iw),-2)':'if(gte(iw,ih),-2,min(${max},ih))'`;

async function sharpness(file: string): Promise<number> {
  const { channels } = await sharp(file)
    .greyscale()
    .resize(480, 480, { fit: "inside" })
    .convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 })
    .stats();
  return channels[0]?.stdev ?? 0;
}

async function videoDuration(ffprobe: string, file: string, signal: AbortSignal): Promise<number> {
  const out = await runProcess(
    ffprobe,
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file],
    { signal },
  );
  const seconds = Number(out.at(-1));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

/** 1. Fotogramas: vídeos (los más nítidos de cada grupo) y fotos, todo a JPEG orientado. */
async function prepareImages(ctx: PipelineContext, capture: CaptureFile[], imagesDir: string, preset: Preset) {
  const srcDir = captureDir(ctx.slug);
  const videos = capture.filter((f) => f.kind === "video");
  const photos = capture.filter((f) => f.kind === "photo");
  const total = videos.length + photos.length;
  let done = 0;
  const step = () => ctx.report("frames", ++done / total);

  if (videos.length > 0) {
    const ffmpeg = await requireTool("ffmpeg");
    const ffprobe = await requireTool("ffprobe");
    const durations = await Promise.all(videos.map((v) => videoDuration(ffprobe, path.join(srcDir, v.name), ctx.signal)));
    const totalSeconds = durations.reduce((a, b) => a + b, 0) || 1;
    const videoBudget = Math.max(preset.targetFrames - photos.length, preset.targetFrames * 0.5);
    const fps = clamp(videoBudget / totalSeconds, 0.5, 6);
    ctx.log(`Vídeo: ${totalSeconds.toFixed(1)} s → ${fps.toFixed(2)} fotogramas/s`);

    for (const [i, video] of videos.entries()) {
      const candDir = path.join(imagesDir, "..", `cand-${i}`);
      await mkdir(candDir, { recursive: true });
      await runProcess(
        ffmpeg,
        [
          "-nostdin", "-hide_banner", "-loglevel", "error", "-i", path.join(srcDir, video.name),
          "-vf", `fps=${(fps * SHARPNESS_CANDIDATES).toFixed(4)},${ffmpegScale(preset.maxResolution)}`,
          "-q:v", "2", path.join(candDir, "%05d.jpg"),
        ],
        { signal: ctx.signal, onLine: ctx.log },
      );

      const candidates = (await readdir(candDir)).filter((n) => n.endsWith(".jpg")).sort();
      const scores = await mapLimit(candidates, 4, ctx.signal, (name) => sharpness(path.join(candDir, name)));
      let kept = 0;
      for (let g = 0; g < candidates.length; g += SHARPNESS_CANDIDATES) {
        let best = g;
        for (let k = g + 1; k < Math.min(g + SHARPNESS_CANDIDATES, candidates.length); k++) {
          if (scores[k] > scores[best]) best = k;
        }
        await rename(path.join(candDir, candidates[best]), path.join(imagesDir, `v${i}_${String(kept++).padStart(5, "0")}.jpg`));
      }
      await rm(candDir, { recursive: true, force: true });
      ctx.log(`${video.name}: ${kept} fotogramas nítidos de ${candidates.length}`);
      step();
    }
  }

  const needsSips = photos.some((p) => /\.(heic|heif)$/i.test(p.name));
  const sips = needsSips ? await findTool("sips") : null;
  if (needsSips && !sips) throw new ReconError("Hay fotos HEIC y solo se pueden convertir en macOS (sips).");

  await mapLimit(photos, 4, ctx.signal, async (photo, i) => {
    let input = path.join(srcDir, photo.name);
    const out = path.join(imagesDir, `p_${String(i).padStart(5, "0")}.jpg`);
    if (sips && /\.(heic|heif)$/i.test(photo.name)) {
      const tmp = `${out}.heic.jpg`;
      await runProcess(sips, ["-s", "format", "jpeg", input, "--out", tmp], { signal: ctx.signal });
      input = tmp;
    }
    await sharp(input)
      .rotate()
      .resize(preset.maxResolution, preset.maxResolution, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 92 })
      .toFile(out);
    if (input !== path.join(srcDir, photo.name)) await rm(input, { force: true });
    step();
  });

  const images = (await readdir(imagesDir)).filter((n) => n.endsWith(".jpg")).sort();
  if (images.length < MIN_IMAGES) {
    throw new ReconError(
      `Solo hay ${images.length} imágenes y hacen falta al menos ${MIN_IMAGES}. Graba un vídeo más largo o sube más fotos.`,
    );
  }
  return images;
}

/** Progreso aproximado de COLMAP a partir de su salida. */
function colmapProgress(line: string, imageCount: number): number | null {
  const extract = /Processed file \[(\d+)\/(\d+)\]/.exec(line);
  if (extract) return 0.3 * (Number(extract[1]) / Number(extract[2]));
  const match = /Matching (?:block|image) \[(\d+)\/(\d+)/.exec(line);
  if (match) return 0.3 + 0.3 * (Number(match[1]) / Number(match[2]));
  const reg = /Registering image #\d+ \((\d+)\)/.exec(line);
  if (reg) return 0.6 + 0.4 * Math.min(1, Number(reg[1]) / imageCount);
  return null;
}

/** 2. COLMAP: posiciones de cámara + nube de puntos. Devuelve el modelo con más cámaras. */
async function runColmap(ctx: PipelineContext, ws: string, images: string[], dataType: "video" | "individual", preset: Preset, singleCamera: boolean) {
  const colmap = await requireTool("colmap");
  await runProcess(
    colmap,
    [
      "automatic_reconstructor",
      "--workspace_path", ws,
      "--image_path", path.join(ws, "images"),
      "--data_type", dataType,
      "--quality", preset.colmapQuality,
      "--camera_model", "OPENCV",
      "--single_camera", singleCamera ? "1" : "0",
      "--sparse", "1",
      "--dense", "0",
      "--use_gpu", "0",
    ],
    {
      signal: ctx.signal,
      onLine: (line) => {
        ctx.log(line);
        const p = colmapProgress(line, images.length);
        if (p !== null) ctx.report("colmap", p);
      },
    },
  );

  const sparseDir = path.join(ws, "sparse");
  const models = (await readdir(sparseDir).catch(() => [])).filter((n) => /^\d+$/.test(n));
  let best: ColmapModel | null = null;
  for (const name of models) {
    const txtDir = path.join(ws, "..", "txt", name);
    await mkdir(txtDir, { recursive: true });
    await runProcess(
      colmap,
      ["model_converter", "--input_path", path.join(sparseDir, name), "--output_path", txtDir, "--output_type", "TXT"],
      { signal: ctx.signal },
    );
    const model = await readColmapTextModel(txtDir);
    if (!best || model.cameras.length > best.cameras.length) best = model;
  }

  const registered = best?.cameras.length ?? 0;
  if (!best || registered < Math.max(MIN_IMAGES, images.length * 0.3)) {
    throw new ReconError(
      `COLMAP solo ha podido situar ${registered} de ${images.length} imágenes. Graba más despacio, con buena luz y que cada zona salga desde varios sitios.`,
    );
  }
  ctx.log(`COLMAP: ${registered}/${images.length} imágenes situadas`);
  return { model: best, registered };
}

/** 3–4. Brush: entrena el Gaussian Splatting y devuelve el .ply final. */
async function runBrush(ctx: PipelineContext, ws: string, outDir: string, preset: Preset): Promise<string> {
  const brush = await requireTool("brush");
  await mkdir(outDir, { recursive: true });
  const exportEvery = Math.round(preset.trainIters / EXPORT_STEPS);
  const total = preset.trainIters;

  // Brush no da progreso fuera de una terminal: se deduce de los checkpoints exportados
  // y se interpola por tiempo entre uno y otro.
  const started = Date.now();
  let lastSeen = "";
  let lastIter = 0;
  let lastAt = started;
  let stepMs = 0;
  const poll = setInterval(() => {
    void readdir(outDir)
      .then(async (names) => {
        const plys = names.filter((n) => /^splat_\d+\.ply$/.test(n)).sort();
        const latest = plys.at(-1);
        if (latest && latest !== lastSeen) {
          lastSeen = latest;
          lastIter = Number(/\d+/.exec(latest)?.[0] ?? 0);
          const now = Date.now();
          stepMs = (now - started) / Math.max(1, Math.round(lastIter / exportEvery));
          lastAt = now;
          // Solo se guarda el último checkpoint (cada uno pesa cientos de MB).
          await Promise.all(plys.slice(0, -1).map((n) => rm(path.join(outDir, n), { force: true })));
        }
        const partial = stepMs > 0 ? Math.min(0.95, (Date.now() - lastAt) / stepMs) / EXPORT_STEPS : 0;
        ctx.report("train", Math.min(0.99, lastIter / total + partial));
      })
      .catch(() => undefined);
  }, 3000);

  try {
    await runProcess(
      brush,
      [
        ws,
        "--total-train-iters", String(total),
        "--max-resolution", String(preset.maxResolution),
        "--sh-degree", String(preset.shDegree),
        "--max-splats", String(preset.maxSplats),
        "--export-path", outDir,
        "--export-name", "splat_{iter}.ply",
        "--export-every", String(exportEvery),
      ],
      { signal: ctx.signal, onLine: ctx.log },
    );
  } finally {
    clearInterval(poll);
  }

  const finals = (await readdir(outDir)).filter((n) => /^splat_\d+\.ply$/.test(n)).sort();
  const final = finals.at(-1);
  if (!final) throw new ReconError("Brush terminó sin generar el archivo 3D.");
  return path.join(outDir, final);
}

/** 5. PLY → SPZ (unas 10× más ligero) con un proceso Node aparte para no cargar el servidor. */
async function toSpz(ctx: PipelineContext, plyPath: string, preset: Preset): Promise<string> {
  const fileName = `scene-${randomUUID().slice(0, 12)}.spz`;
  const relative = tourRelativePath(ctx.slug, "splat", fileName);
  const absolute = resolveStoragePath(relative.split("/"));
  await mkdir(path.dirname(absolute), { recursive: true });
  const script = path.resolve(process.cwd(), "scripts", "recon", "ply-to-spz.mjs");
  await runProcess(process.execPath, [script, plyPath, absolute, String(preset.shDegree)], {
    signal: ctx.signal,
    onLine: ctx.log,
  });
  return relative;
}

async function makeCover(slug: string, imagesDir: string, images: string[]): Promise<string> {
  const middle = images[Math.floor(images.length / 2)];
  const data = await sharp(path.join(imagesDir, middle))
    .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  return saveTourFile(slug, "photos", `cover-${randomUUID().slice(0, 12)}.webp`, data);
}

export function workDir(slug: string): string {
  return resolveStoragePath(["tours", slug, "recon"]);
}

/** Ejecuta la reconstrucción completa. Lanza ReconError con un mensaje para el usuario. */
export async function runPipeline(ctx: PipelineContext): Promise<PipelineResult> {
  const preset = PRESETS[ctx.quality];
  const capture = await listCapture(ctx.slug);
  if (capture.length === 0) throw new ReconError("Sube primero un vídeo o fotos de la casa.");

  const root = workDir(ctx.slug);
  const ws = path.join(root, "ws");
  const imagesDir = path.join(ws, "images");
  await rm(root, { recursive: true, force: true });
  await mkdir(imagesDir, { recursive: true });

  ctx.report("frames", 0);
  const images = await prepareImages(ctx, capture, imagesDir, preset);
  const coverPath = await makeCover(ctx.slug, imagesDir, images);

  const videos = capture.filter((f) => f.kind === "video").length;
  const onlyVideo = videos === capture.length;
  const onlyPhotos = videos === 0;
  ctx.report("colmap", 0);
  const { model, registered } = await runColmap(
    ctx,
    ws,
    images,
    onlyVideo ? "video" : "individual",
    preset,
    (onlyVideo && videos === 1) || onlyPhotos,
  );

  ctx.report("align", 0);
  const alignment = computeAlignment(model);

  ctx.report("train", 0);
  const ply = await runBrush(ctx, ws, path.join(root, "out"), preset);

  ctx.report("export", 0);
  const splatPath = await toSpz(ctx, ply, preset);
  await rm(root, { recursive: true, force: true });
  ctx.report("export", 1);

  const warning =
    registered < images.length * 0.7
      ? `Solo se han podido usar ${registered} de ${images.length} imágenes: puede haber zonas borrosas o vacías.`
      : null;
  return { splatPath, coverPath, alignment, warning };
}

export { STAGE_RANGE };
