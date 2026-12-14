"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import {
  ArrowLeft,
  Box,
  Eye,
  Film,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button, LinkButton } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import {
  RECON_STAGE_LABEL,
  type CaptureFile,
  type ReconInfo,
  type ReconQuality,
  type ReconTools,
  type Tour,
} from "@/lib/types";
import { DynamicSplatPreview } from "./SplatDynamic";

interface Splat3DEditorProps {
  initialTour: Tour;
}

const POLL_MS = 2000;
const ACCEPT = "video/*,image/*,.mov,.mp4,.m4v,.heic,.heif";

const QUALITY_OPTIONS: { value: ReconQuality; title: string; detail: string }[] = [
  { value: "fast", title: "Rápida", detail: "Para comprobar la grabación · aprox. 10–25 min" },
  { value: "high", title: "Alta", detail: "Para el tour final · aprox. 40–90 min" },
];

const CAPTURE_TIPS = [
  "Vídeo en horizontal, 4K a 30 fps y con «Vídeo HDR» desactivado (Ajustes › Cámara › Grabar vídeo).",
  "Mantén el dedo en la pantalla hasta que salga «Bloqueo AE/AF» para que la luz no cambie.",
  "Camina despacio, como en un museo, y gira suave. Lo movido es lo que más empeora el resultado.",
  "En cada estancia: recorre el borde mirando al centro y luego cruza mirando a las paredes.",
  "Pasa por las puertas despacio para unir unas estancias con otras.",
  "Todas las luces encendidas, puertas abiertas y nada moviéndose (personas, mascotas, cortinas).",
  "Evita grabar ventanas y espejos de frente. Unos 1–2 minutos por estancia.",
];

const TOOL_LABEL: Record<keyof ReconTools, string> = {
  ffmpeg: "ffmpeg",
  ffprobe: "ffprobe",
  colmap: "COLMAP",
  brush: "Brush",
  sips: "sips",
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Subida en streaming con progreso (envía el File tal cual, nunca FormData). */
function uploadCapture(slug: string, file: File, onProgress: (loaded: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/tours/${slug}/upload?${new URLSearchParams({ type: "capture", filename: file.name })}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = `No se pudo subir ${file.name}`;
      try {
        message = (JSON.parse(xhr.responseText) as { error?: string }).error ?? message;
      } catch {
        // respuesta sin JSON
      }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error("Error de red durante la subida"));
    xhr.send(file);
  });
}

export function Splat3DEditor({ initialTour }: Splat3DEditorProps) {
  const [tour, setTour] = useState<Tour>(initialTour);
  const [info, setInfo] = useState<ReconInfo | null>(null);
  const [quality, setQuality] = useState<ReconQuality>("high");
  const [upload, setUpload] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const slug = tour.slug;

  const running = info?.state.status === "RUNNING";

  const refresh = useCallback(async (): Promise<ReconInfo | null> => {
    const res = await fetch(`/api/tours/${slug}/reconstruct`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return null;
    const next = (await res.json()) as ReconInfo;
    setInfo(next);
    return next;
  }, [slug]);

  const reloadTour = useCallback(async () => {
    const res = await fetch(`/api/tours/${slug}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setTour((await res.json()) as Tour);
  }, [slug]);

  useEffect(() => {
    let alive = true;
    fetch(`/api/tours/${slug}/reconstruct`, { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<ReconInfo>) : null))
      .then((next) => {
        if (alive && next) setInfo(next);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [slug]);

  // Mientras se genera, consulta el progreso; al terminar recarga el tour con el 3D nuevo.
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(async () => {
      const next = await refresh();
      if (next && next.state.status !== "RUNNING") {
        if (next.state.status === "DONE") {
          await reloadTour();
          setToast("¡3D listo!");
        }
      }
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [running, refresh, reloadTour]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function handleFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (files.length === 0 || upload) return;
    setError(null);
    const total = files.reduce((acc, f) => acc + f.size, 0);
    let base = 0;
    setUpload({ done: 0, total });
    try {
      for (const file of files) {
        await uploadCapture(slug, file, (loaded) => setUpload({ done: base + loaded, total }));
        base += file.size;
      }
      setToast(files.length === 1 ? "Archivo subido" : `${files.length} archivos subidos`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al subir");
    } finally {
      setUpload(null);
      if (fileRef.current) fileRef.current.value = "";
      void refresh();
    }
  }

  async function removeCapture(file?: CaptureFile) {
    const query = file ? `?${new URLSearchParams({ name: file.name })}` : "";
    const res = await fetch(`/api/tours/${slug}/capture${query}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) setError("No se pudo borrar el material.");
    void refresh();
  }

  async function start() {
    setError(null);
    const res = await fetch(`/api/tours/${slug}/reconstruct`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quality }),
    }).catch(() => null);
    if (!res?.ok) {
      const body = (await res?.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "No se pudo iniciar el procesado.");
      return;
    }
    await refresh();
  }

  async function cancel() {
    await fetch(`/api/tours/${slug}/reconstruct`, { method: "DELETE" }).catch(() => null);
    await refresh();
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (!running) void handleFiles(e.dataTransfer.files);
  }

  const onPreviewError = useCallback((message: string) => setError(message), []);

  const capture = info?.capture ?? [];
  const videos = capture.filter((f) => f.kind === "video").length;
  const photos = capture.length - videos;
  const missing = info
    ? (Object.keys(TOOL_LABEL) as (keyof ReconTools)[]).filter((k) => k !== "sips" && !info.tools[k])
    : [];
  const state = info?.state;
  const canStart = !!info && capture.length > 0 && missing.length === 0 && !running && !upload;

  return (
    <>
      <AppHeader
        action={
          <div className="flex items-center gap-2">
            <LinkButton href="/" variant="ghost">
              <ArrowLeft className="size-4" aria-hidden /> <span className="hidden sm:inline">Proyectos</span>
            </LinkButton>
            <LinkButton href={`/tour/${slug}`} variant="secondary">
              <Eye className="size-4" aria-hidden /> Ver tour
            </LinkButton>
          </div>
        }
      />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 pb-16 pt-6">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
            <Box className="size-3.5" aria-hidden /> Tour 3D
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{tour.title}</h1>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {missing.length > 0 && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-semibold">
              <TriangleAlert className="size-4" aria-hidden /> Falta instalar: {missing.map((k) => TOOL_LABEL[k]).join(", ")}
            </p>
            <p className="mt-1">
              Ejecuta esto una vez en la Terminal del Mac, dentro de la carpeta del proyecto, y reinicia el servidor:
            </p>
            <code className="mt-2 block rounded-lg bg-white px-3 py-2 font-mono text-xs">npm run setup:3d</code>
          </section>
        )}

        {/* 1 · Material */}
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">1 · Vídeo o fotos de la casa</h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Uno o varios vídeos, fotos (mínimo 20, mejor 50+) o las dos cosas.
              </p>
            </div>
            {capture.length > 0 && !running && (
              <Button variant="ghost" className="text-slate-500 hover:text-red-600" onClick={() => removeCapture()}>
                <Trash2 className="size-4" aria-hidden /> Borrar todo
              </Button>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!running) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`mt-4 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              dragging ? "border-brand-400 bg-brand-50" : "border-slate-200 bg-slate-50/60"
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              multiple
              hidden
              onChange={(e) => e.target.files && void handleFiles(e.target.files)}
            />
            {upload ? (
              <div className="mx-auto max-w-sm">
                <p className="text-sm font-medium text-slate-700">
                  Subiendo… {formatBytes(upload.done)} de {formatBytes(upload.total)}
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-brand-600 transition-all"
                    style={{ width: `${Math.round((upload.done / Math.max(1, upload.total)) * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <>
                <Button onClick={() => fileRef.current?.click()} disabled={running}>
                  <Upload className="size-4" aria-hidden /> Subir vídeo o fotos
                </Button>
                <p className="mt-2 text-xs text-slate-500">o arrástralos aquí · .mov, .mp4, .jpg, .heic</p>
              </>
            )}
          </div>

          {capture.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-medium text-slate-500">
                {videos > 0 && `${videos} vídeo${videos > 1 ? "s" : ""}`}
                {videos > 0 && photos > 0 && " · "}
                {photos > 0 && `${photos} foto${photos > 1 ? "s" : ""}`} ·{" "}
                {formatBytes(capture.reduce((acc, f) => acc + f.bytes, 0))}
              </p>
              <ul className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-auto">
                {capture.map((file) => (
                  <li
                    key={file.name}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 py-1 pl-2 pr-1 text-xs text-slate-600"
                  >
                    {file.kind === "video" ? (
                      <Film className="size-3.5" aria-hidden />
                    ) : (
                      <ImageIcon className="size-3.5" aria-hidden />
                    )}
                    {formatBytes(file.bytes)}
                    {!running && (
                      <button
                        type="button"
                        onClick={() => removeCapture(file)}
                        aria-label="Quitar archivo"
                        className="grid size-5 place-items-center rounded text-slate-400 hover:bg-white hover:text-red-600"
                      >
                        ×
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <details className="group mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-slate-800">
              <Lightbulb className="size-4 text-amber-500" aria-hidden /> Cómo grabar para que salga bien
            </summary>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              {CAPTURE_TIPS.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </details>
        </section>

        {/* 2 · Generar */}
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">2 · Generar el 3D</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Se procesa en este Mac. Puedes cerrar esta página: sigue en segundo plano mientras el servidor esté abierto.
          </p>

          {running && state ? (
            <div className="mt-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                  <Loader2 className="size-4 animate-spin text-brand-600" aria-hidden />
                  {state.stage ? RECON_STAGE_LABEL[state.stage] : "Preparando"}…
                </span>
                <span className="tabular-nums text-slate-500">{state.progress}%</span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-brand-600 transition-all duration-700" style={{ width: `${state.progress}%` }} />
              </div>
              <Button variant="secondary" className="mt-4" onClick={cancel}>
                <Square className="size-4" aria-hidden /> Cancelar
              </Button>
            </div>
          ) : (
            <>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {QUALITY_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                      quality === opt.value ? "border-brand-400 bg-brand-50/60" : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="quality"
                      value={opt.value}
                      checked={quality === opt.value}
                      onChange={() => setQuality(opt.value)}
                      className="mt-1 accent-brand-600"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-slate-900">{opt.title}</span>
                      <span className="block text-xs text-slate-500">{opt.detail}</span>
                    </span>
                  </label>
                ))}
              </div>

              {state?.message && (state.status === "ERROR" || state.status === "DONE") && (
                <p
                  className={`mt-4 rounded-xl px-4 py-3 text-sm ${
                    state.status === "ERROR" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {state.message}
                </p>
              )}

              <Button className="mt-4" onClick={start} disabled={!canStart}>
                <Sparkles className="size-4" aria-hidden /> {tour.splatPath ? "Volver a generar" : "Generar 3D"}
              </Button>
            </>
          )}

          {info && info.logTail.length > 0 && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowLog((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                <Terminal className="size-3.5" aria-hidden /> {showLog ? "Ocultar registro" : "Ver registro técnico"}
              </button>
              {showLog && (
                <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-200">
                  {info.logTail.join("\n")}
                </pre>
              )}
            </div>
          )}
        </section>

        {/* 3 · Resultado */}
        {tour.splatPath && (
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">3 · Resultado</h2>
            <p className="mt-0.5 mb-4 text-sm text-slate-500">
              Camina por dentro para revisarlo. Si el suelo o el tamaño no cuadran, ajústalo y guarda.
            </p>
            <DynamicSplatPreview
              key={`${tour.splatPath}`}
              tour={tour}
              onSaved={(next) => {
                setTour(next);
                setToast("Ajustes guardados");
              }}
              onError={onPreviewError}
            />
          </section>
        )}
      </main>
      <Toast message={toast} />
    </>
  );
}
