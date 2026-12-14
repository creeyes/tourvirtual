"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Compass, MousePointerClick, Pencil } from "lucide-react";
import { RoomLabel } from "@/components/shared/RoomLabel";
import { buttonClass, LinkButton } from "@/components/ui/Button";
import type { Tour } from "@/lib/types";
import { boundsFromWalkable, WalkControls } from "./controls";
import { SplatScene } from "./scene";

interface SplatViewerProps {
  tour: Tour;
}

export default function SplatViewer({ tour }: SplatViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const joystickRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<WalkControls | null>(null);

  const [loadPct, setLoadPct] = useState<number>(tour.splatPath ? 5 : 100);
  const [fps, setFps] = useState<number>(0);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gyroSupported, setGyroSupported] = useState(false);
  const [gyroOn, setGyroOn] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !tour.splatPath) return;

    const canGyro =
      window.isSecureContext &&
      typeof DeviceOrientationEvent !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches;
    const gyroTimer = window.setTimeout(() => setGyroSupported(canGyro), 0);

    const splatScene = new SplatScene({
      container: host,
      splatPath: tour.splatPath,
      transform: tour.transform,
      spawn: tour.spawn,
      eyeHeight: tour.eyeHeight,
      showFloorGrid: false,
      onProgress: (p) => setLoadPct(p),
      onLoaded: () => setLoadPct(100),
      onError: (msg) => setError(msg),
      onFps: (val) => setFps(val),
    });

    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    const controls = new WalkControls({
      camera: splatScene.camera,
      domElement: splatScene.renderer.domElement,
      joystickZone: isTouch ? joystickRef.current : null,
      eyeHeight: tour.eyeHeight,
      enablePointerLock: !isTouch,
      bounds: boundsFromWalkable(tour.walkable),
      onPointerLockChange: (locked) => setPointerLocked(locked),
    });
    controlsRef.current = controls;

    splatScene.start((delta) => controls.update(delta));

    return () => {
      window.clearTimeout(gyroTimer);
      controls.dispose();
      splatScene.dispose();
      controlsRef.current = null;
    };
  }, [tour.eyeHeight, tour.spawn, tour.splatPath, tour.transform, tour.walkable]);

  if (!tour.splatPath) {
    return (
      <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">{tour.title}</h1>
        <p className="mt-2 text-sm text-slate-500">
          Este tour 3D todavía no está generado. Sube un vídeo o fotos desde el editor y pulsa «Generar 3D».
        </p>
        <div className="mt-6 flex gap-2">
          <LinkButton href="/" variant="secondary">
            Proyectos
          </LinkButton>
          <LinkButton href={`/editor/${tour.slug}`}>
            <Pencil className="size-4" aria-hidden /> Abrir editor
          </LinkButton>
        </div>
      </main>
    );
  }

  async function toggleGyro() {
    if (!controlsRef.current) return;
    const active = await controlsRef.current.setGyroEnabled(!gyroOn);
    setGyroOn(active);
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-900 select-none">
      {/* Canvas 3D */}
      <div ref={hostRef} className="size-full cursor-grab touch-none active:cursor-grabbing" />

      {/* Barra superior flotante */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <Link
            href="/"
            aria-label="Volver a proyectos"
            className={buttonClass(
              "secondary",
              "size-11 rounded-full bg-white/90 px-0 shadow-md ring-1 ring-slate-900/5 backdrop-blur",
            )}
          >
            <ArrowLeft className="size-4.5" aria-hidden />
          </Link>
          <RoomLabel name={tour.title} className="min-w-0 max-w-[45vw] sm:max-w-[60vw]" />
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          {fps > 0 && (
            <span className="hidden rounded-full bg-slate-900/75 px-2.5 py-1.5 text-xs font-semibold text-white shadow backdrop-blur sm:inline">
              {fps} FPS
            </span>
          )}

          {gyroSupported && (
            <button
              type="button"
              onClick={toggleGyro}
              aria-label={gyroOn ? "Desactivar giroscopio" : "Activar giroscopio"}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold shadow-md ring-1 backdrop-blur ${
                gyroOn
                  ? "bg-brand-600 text-white ring-brand-700/20"
                  : "bg-white/90 text-slate-800 ring-slate-900/5"
              }`}
            >
              <Compass className="size-4" aria-hidden />
              <span>Giro</span>
            </button>
          )}

          <Link
            href={`/editor/${tour.slug}`}
            aria-label="Abrir editor"
            title="Editar tour 3D"
            className={buttonClass(
              "secondary",
              "size-11 rounded-full bg-white/90 px-0 shadow-md ring-1 ring-slate-900/5 backdrop-blur sm:w-auto sm:px-3.5",
            )}
          >
            <Pencil className="size-4" aria-hidden />
            <span className="hidden sm:inline">Editor</span>
          </Link>
        </div>
      </div>

      {/* Botón discreto de Pointer Lock en PC */}
      {!pointerLocked && loadPct >= 100 && !error && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 hidden justify-center sm:flex">
          <button
            type="button"
            onClick={() => controlsRef.current?.requestPointerLock()}
            className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-white/90 px-4 text-xs font-semibold text-slate-700 shadow-lg ring-1 ring-slate-900/5 backdrop-blur hover:bg-white"
          >
            <MousePointerClick className="size-4 text-brand-600" aria-hidden />
            Clic para caminar (WASD + ratón · Shift correr · Doble clic para ir a un punto · Esc soltar)
          </button>
        </div>
      )}

      {/* Ayuda táctil */}
      {loadPct >= 100 && !error && (
        <p className="pointer-events-none fixed inset-x-0 top-20 z-10 px-4 text-center text-xs font-medium text-white/80 drop-shadow sm:hidden">
          Joystick para andar · arrastra para mirar · doble toque para ir
        </p>
      )}

      {/* Joystick táctil en móvil (abajo a la izquierda) */}
      <div
        ref={joystickRef}
        className="fixed bottom-5 left-5 z-20 size-32 sm:hidden"
        aria-label="Joystick de movimiento"
      />

      {/* Progreso de carga */}
      {loadPct < 100 && !error && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-slate-900/80 backdrop-blur-xs">
          <div className="w-72 rounded-2xl bg-white p-5 text-center shadow-xl ring-1 ring-slate-900/5">
            <p className="text-sm font-semibold text-slate-900">Cargando recorrido 3D…</p>
            <p className="mt-1 text-xs text-slate-500">{loadPct}%</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-brand-600 transition-all" style={{ width: `${loadPct}%` }} />
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-white/90 p-4">
          <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl ring-1 ring-red-100">
            <p className="text-sm font-semibold text-red-700">{error}</p>
            <LinkButton href={`/editor/${tour.slug}`} className="mt-4">
              Volver al editor
            </LinkButton>
          </div>
        </div>
      )}
    </div>
  );
}
