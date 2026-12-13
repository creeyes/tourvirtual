"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ArrowDownToLine, ArrowLeft, Check, Crosshair, Eye, RotateCcw, Save, Upload } from "lucide-react";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button, LinkButton } from "@/components/ui/Button";
import { ModeBadge } from "@/components/ui/ModeBadge";
import type { Spawn, SplatTransform, Tour } from "@/lib/types";
import { WalkControls } from "./controls";
import { DEFAULT_TRANSFORM, SplatScene } from "./scene";

interface SplatEditorProps {
  initialTour: Tour;
}

interface EulerDeg {
  x: number;
  y: number;
  z: number;
}

function quatToDeg(q: [number, number, number, number]): EulerDeg {
  const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(q[0], q[1], q[2], q[3]), "YXZ");
  return {
    x: Math.round(THREE.MathUtils.radToDeg(euler.x)),
    y: Math.round(THREE.MathUtils.radToDeg(euler.y)),
    z: Math.round(THREE.MathUtils.radToDeg(euler.z)),
  };
}

function degToQuat(deg: EulerDeg): [number, number, number, number] {
  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(deg.x),
    THREE.MathUtils.degToRad(deg.y),
    THREE.MathUtils.degToRad(deg.z),
    "YXZ",
  );
  const q = new THREE.Quaternion().setFromEuler(euler);
  return [Number(q.x.toFixed(5)), Number(q.y.toFixed(5)), Number(q.z.toFixed(5)), Number(q.w.toFixed(5))];
}

/** Subida en streaming con progreso real usando XMLHttpRequest (envía File directo, nunca FormData). */
function uploadSplatStream(
  slug: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<{ splatPath: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const params = new URLSearchParams({ type: "splat", filename: file.name });
    xhr.open("POST", `/api/tours/${slug}/upload?${params.toString()}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText) as { splatPath: string });
      } else {
        try {
          const err = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(err.error ?? "Error al subir el archivo 3D"));
        } catch {
          reject(new Error("Error al subir el archivo 3D"));
        }
      }
    };
    xhr.onerror = () => reject(new Error("Error de red durante la subida"));
    xhr.send(file);
  });
}

export default function SplatEditor({ initialTour }: SplatEditorProps) {
  const [splatPath, setSplatPath] = useState<string | null>(initialTour.splatPath);
  const [transform, setTransform] = useState<SplatTransform>(initialTour.transform ?? DEFAULT_TRANSFORM);
  const [rotDeg, setRotDeg] = useState<EulerDeg>(() =>
    quatToDeg((initialTour.transform ?? DEFAULT_TRANSFORM).quaternion),
  );
  const [spawn, setSpawn] = useState<Spawn | null>(initialTour.spawn);
  const [eyeHeight, setEyeHeight] = useState<number>(initialTour.eyeHeight);

  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [loadPct, setLoadPct] = useState<number>(initialTour.splatPath ? 5 : 100);
  const [fps, setFps] = useState<number>(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<SplatScene | null>(null);
  const controlsRef = useRef<WalkControls | null>(null);
  const initialRef = useRef({ splatPath, transform, spawn, eyeHeight });

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const init = initialRef.current;

    const splatScene = new SplatScene({
      container: host,
      splatPath: init.splatPath,
      transform: init.transform,
      spawn: init.spawn,
      eyeHeight: init.eyeHeight,
      showFloorGrid: true,
      onProgress: (p) => setLoadPct(p),
      onLoaded: () => setLoadPct(100),
      onError: (msg) => setError(msg),
      onFps: (val) => setFps(val),
    });

    const controls = new WalkControls({
      camera: splatScene.camera,
      domElement: splatScene.renderer.domElement,
      eyeHeight: init.eyeHeight,
      enablePointerLock: false,
    });

    sceneRef.current = splatScene;
    controlsRef.current = controls;
    splatScene.start((delta) => controls.update(delta));

    return () => {
      controls.dispose();
      splatScene.dispose();
      controlsRef.current = null;
      sceneRef.current = null;
    };
  }, []);

  function updateTransform(next: SplatTransform) {
    setTransform(next);
    sceneRef.current?.applyTransform(next);
    setDirty(true);
    setSavedNotice(false);
  }

  function handleRotationChange(axis: keyof EulerDeg, value: number) {
    const nextDeg = { ...rotDeg, [axis]: value };
    setRotDeg(nextDeg);
    updateTransform({ ...transform, quaternion: degToQuat(nextDeg) });
  }

  function handleSnapFloor() {
    if (!sceneRef.current) return;
    const snapped = sceneRef.current.computeFloorSnap(transform);
    updateTransform(snapped);
  }

  function handleResetTransform() {
    setRotDeg({ x: 0, y: 0, z: 0 });
    updateTransform(DEFAULT_TRANSFORM);
  }

  function handleSetSpawn() {
    if (!sceneRef.current) return;
    setSpawn(sceneRef.current.getSpawn());
    setDirty(true);
    setSavedNotice(false);
  }

  function handleEyeHeightChange(val: number) {
    const clamped = Math.min(2.5, Math.max(0.5, val));
    setEyeHeight(clamped);
    sceneRef.current?.setEyeHeight(clamped);
    controlsRef.current?.setEyeHeight(clamped);
    setDirty(true);
    setSavedNotice(false);
  }

  async function handleFileSelect(file: File) {
    setError(null);
    setUploadPct(0);
    try {
      const { splatPath: nextPath } = await uploadSplatStream(initialTour.slug, file, setUploadPct);
      setSplatPath(nextPath);
      setUploadPct(null);
      setLoadPct(5);
      sceneRef.current?.loadSplat(
        nextPath,
        transform,
        (p) => setLoadPct(p),
        () => setLoadPct(100),
        (msg) => setError(msg),
      );
    } catch (err) {
      setUploadPct(null);
      setError(err instanceof Error ? err.message : "No se pudo subir el archivo 3D");
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/tours/${initialTour.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transform, spawn, eyeHeight }),
    }).catch(() => null);
    setSaving(false);

    if (!res?.ok) {
      setError("No se pudieron guardar los ajustes 3D.");
      return;
    }
    setDirty(false);
    setSavedNotice(true);
  }

  return (
    <div className="flex h-dvh flex-col bg-white">
      <AppHeader
        action={
          <div className="flex items-center gap-2">
            <LinkButton href="/" variant="ghost" className="px-2.5">
              <ArrowLeft className="size-4" aria-hidden />
              <span className="hidden sm:inline">Proyectos</span>
            </LinkButton>
            <LinkButton href={`/tour/${initialTour.slug}`} variant="secondary" className="px-3">
              <Eye className="size-4" aria-hidden />
              <span className="hidden sm:inline">Previsualizar</span>
            </LinkButton>
            <Button onClick={handleSave} disabled={saving || !dirty} className="px-3">
              {savedNotice && !dirty ? <Check className="size-4" aria-hidden /> : <Save className="size-4" aria-hidden />}
              <span>{saving ? "Guardando…" : dirty ? "Guardar*" : "Guardado"}</span>
            </Button>
          </div>
        }
      />

      <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_320px]">
        {/* Escena 3D */}
        <div className="relative min-h-[48dvh] bg-slate-50 lg:min-h-0">
          <div ref={canvasHostRef} className="size-full cursor-grab touch-none active:cursor-grabbing" />

          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm ring-1 ring-slate-900/5 backdrop-blur">
              {initialTour.title}
            </span>
            <ModeBadge mode={initialTour.mode} />
            {fps > 0 && (
              <span className="rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white">
                {fps} FPS
              </span>
            )}
          </div>

          <p className="pointer-events-none absolute bottom-3 left-3 hidden rounded-full bg-white/85 px-3 py-1 text-xs text-slate-600 shadow-sm backdrop-blur sm:block">
            Arrastra para mirar · WASD / flechas para moverte · Doble clic en el suelo para teletransportarte
          </p>

          {splatPath && loadPct < 100 && (
            <div className="absolute inset-0 grid place-items-center bg-white/80 backdrop-blur-xs">
              <div className="w-64 rounded-2xl bg-white p-4 text-center shadow-lg ring-1 ring-slate-900/5">
                <p className="text-sm font-semibold text-slate-800">Cargando escena 3D… {loadPct}%</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full bg-brand-600 transition-all" style={{ width: `${loadPct}%` }} />
                </div>
              </div>
            </div>
          )}

          {!splatPath && uploadPct === null && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center p-4">
              <div className="pointer-events-auto max-w-sm rounded-2xl border border-dashed border-slate-300 bg-white/95 p-6 text-center shadow-sm">
                <Upload className="mx-auto size-9 text-brand-500" strokeWidth={1.6} aria-hidden />
                <h2 className="mt-3 text-base font-semibold text-slate-900">Sube tu archivo 3D (.spz / .ply)</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Exporta desde Scaniverse o SuperSplat en formato .spz (recomendado) o .ply.
                </p>
                <Button className="mt-4" onClick={() => fileRef.current?.click()}>
                  <Upload className="size-4" aria-hidden /> Elegir archivo 3D
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Panel lateral */}
        <aside className="overflow-y-auto border-t border-slate-100 bg-white p-4 lg:border-l lg:border-t-0">
          <div className="space-y-5">
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            {/* Subida de archivo 3D */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">Modelo 3D (Splat)</h2>
                <Button
                  variant="secondary"
                  className="min-h-9 px-3 text-xs"
                  disabled={uploadPct !== null}
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="size-3.5" aria-hidden />
                  {splatPath ? "Reemplazar" : "Subir .spz/.ply"}
                </Button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".spz,.ply,.splat,.ksplat,.sog"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleFileSelect(file);
                    e.target.value = "";
                  }
                }}
              />
              {uploadPct !== null && (
                <div className="mt-2">
                  <p className="text-xs font-medium text-brand-700">Subiendo… {uploadPct}%</p>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-brand-600 transition-all" style={{ width: `${uploadPct}%` }} />
                  </div>
                </div>
              )}
              {splatPath && uploadPct === null && (
                <p className="mt-1 truncate text-xs text-slate-500" title={splatPath}>
                  Archivo activo: {splatPath.split("/").pop()}
                </p>
              )}
            </div>

            {/* Orientación y escala */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Orientación y escala</h3>
                <button
                  type="button"
                  onClick={handleResetTransform}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                >
                  <RotateCcw className="size-3.5" /> Reset
                </button>
              </div>

              {(["x", "y", "z"] as const).map((axis) => (
                <label key={axis} className="block">
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Rotación {axis.toUpperCase()}</span>
                    <span className="font-mono">{rotDeg[axis]}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={rotDeg[axis]}
                    onChange={(e) => handleRotationChange(axis, Number(e.target.value))}
                    className="mt-1 w-full accent-brand-600"
                  />
                </label>
              ))}

              <label className="block">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Escala</span>
                  <span className="font-mono">{transform.scale.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={3}
                  step={0.05}
                  value={transform.scale}
                  onChange={(e) => updateTransform({ ...transform, scale: Number(e.target.value) })}
                  className="mt-1 w-full accent-brand-600"
                />
              </label>

              <Button variant="secondary" className="w-full" disabled={!splatPath} onClick={handleSnapFloor}>
                <ArrowDownToLine className="size-4" aria-hidden /> Fijar suelo (y = 0)
              </Button>
            </div>

            {/* Punto inicial y altura de ojos */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">Cámara y punto inicial</h3>

              <label className="block">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Altura de ojos</span>
                  <span className="font-mono">{eyeHeight.toFixed(2)} m</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={2.2}
                  step={0.05}
                  value={eyeHeight}
                  onChange={(e) => handleEyeHeightChange(Number(e.target.value))}
                  className="mt-1 w-full accent-brand-600"
                />
              </label>

              <Button variant="secondary" className="w-full" onClick={handleSetSpawn}>
                <Crosshair className="size-4" aria-hidden /> Empezar aquí
              </Button>
              {spawn && (
                <p className="text-[11px] text-slate-500">
                  Spawn: ({spawn.pos[0].toFixed(1)}, {spawn.pos[2].toFixed(1)}) m · giro{" "}
                  {Math.round(THREE.MathUtils.radToDeg(spawn.yaw))}°
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
