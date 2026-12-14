"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Crosshair, Maximize2, Minimize2, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { Spawn, SplatTransform, Tour } from "@/lib/types";
import { boundsFromWalkable, WalkControls } from "./controls";
import { DEFAULT_TRANSFORM, SplatScene } from "./scene";

interface SplatPreviewProps {
  tour: Tour;
  onSaved: (tour: Tour) => void;
  onError: (message: string) => void;
}

const FLOOR_STEP = 0.05; // m
const SCALE_STEP = 1.05;

/** Escala toda la escena respecto al origen: el suelo (y = 0) se queda en su sitio. */
function scaleTransform(t: SplatTransform, factor: number): SplatTransform {
  return {
    ...t,
    position: [t.position[0] * factor, t.position[1] * factor, t.position[2] * factor],
    scale: Number((t.scale * factor).toFixed(6)),
  };
}

function shiftFloor(t: SplatTransform, dy: number): SplatTransform {
  return { ...t, position: [t.position[0], Number((t.position[1] + dy).toFixed(4)), t.position[2]] };
}

/** Vista previa caminable dentro del editor + ajustes finos de nivelación y punto de inicio. */
export default function SplatPreview({ tour, onSaved, onError }: SplatPreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SplatScene | null>(null);
  const controlsRef = useRef<WalkControls | null>(null);
  const initialRef = useRef(tour);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const [transform, setTransform] = useState<SplatTransform>(tour.transform ?? DEFAULT_TRANSFORM);
  const [spawn, setSpawn] = useState<Spawn | null>(tour.spawn);
  const [loadPct, setLoadPct] = useState(5);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const init = initialRef.current;
    if (!host || !init.splatPath) return;

    const splatScene = new SplatScene({
      container: host,
      splatPath: init.splatPath,
      transform: init.transform,
      spawn: init.spawn,
      eyeHeight: init.eyeHeight,
      onProgress: setLoadPct,
      onLoaded: () => setLoadPct(100),
      onError: (message) => onErrorRef.current(message),
    });
    const controls = new WalkControls({
      camera: splatScene.camera,
      domElement: splatScene.renderer.domElement,
      eyeHeight: init.eyeHeight,
      enablePointerLock: false,
      bounds: boundsFromWalkable(init.walkable),
    });
    sceneRef.current = splatScene;
    controlsRef.current = controls;
    splatScene.start((delta) => controls.update(delta));

    return () => {
      controls.dispose();
      splatScene.dispose();
      sceneRef.current = null;
      controlsRef.current = null;
    };
  }, []);

  function update(next: SplatTransform) {
    setTransform(next);
    sceneRef.current?.applyTransform(next);
    setDirty(true);
  }

  function setStartHere() {
    const scene = sceneRef.current;
    if (!scene) return;
    setSpawn(scene.getSpawn());
    setDirty(true);
  }

  function goToStart() {
    const start = spawn ?? initialRef.current.spawn;
    if (start) controlsRef.current?.setPose(start.pos[0], start.pos[2], start.yaw);
  }

  async function save() {
    setSaving(true);
    const res = await fetch(`/api/tours/${tour.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transform, spawn }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      onError("No se pudieron guardar los ajustes.");
      return;
    }
    setDirty(false);
    onSaved((await res.json()) as Tour);
  }

  const adjustBtn = "min-h-10 px-3 text-xs";

  return (
    <div className="space-y-3">
      <div
        className={
          expanded
            ? "fixed inset-0 z-40 bg-slate-900"
            : "relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-slate-900"
        }
      >
        <div ref={hostRef} className="size-full cursor-grab touch-none active:cursor-grabbing" />
        {loadPct < 100 && (
          <div className="absolute inset-0 grid place-items-center text-sm font-medium text-white/80">
            Cargando 3D… {loadPct}%
          </div>
        )}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? "Salir de pantalla completa" : "Pantalla completa"}
          className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-white/90 text-slate-700 shadow"
        >
          {expanded ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
        </button>
        <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs font-medium text-white/80 drop-shadow">
          WASD o flechas para andar · arrastra para mirar · doble clic para ir a un punto
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-medium text-slate-500">Ajustes:</span>
        <Button variant="secondary" className={adjustBtn} onClick={() => update(shiftFloor(transform, -FLOOR_STEP))} title="Si parece que flotas">
          <ArrowDown className="size-3.5" aria-hidden /> Bajar casa
        </Button>
        <Button variant="secondary" className={adjustBtn} onClick={() => update(shiftFloor(transform, FLOOR_STEP))} title="Si parece que te hundes">
          <ArrowUp className="size-3.5" aria-hidden /> Subir casa
        </Button>
        <Button variant="secondary" className={adjustBtn} onClick={() => update(scaleTransform(transform, SCALE_STEP))} title="Si todo parece pequeño">
          <Maximize2 className="size-3.5" aria-hidden /> Más grande
        </Button>
        <Button variant="secondary" className={adjustBtn} onClick={() => update(scaleTransform(transform, 1 / SCALE_STEP))} title="Si todo parece enorme">
          <Minimize2 className="size-3.5" aria-hidden /> Más pequeña
        </Button>
        <Button variant="secondary" className={adjustBtn} onClick={setStartHere} title="El tour empezará en esta posición y mirando hacia aquí">
          <Crosshair className="size-3.5" aria-hidden /> Empezar aquí
        </Button>
        <Button variant="ghost" className={adjustBtn} onClick={goToStart}>
          <RotateCcw className="size-3.5" aria-hidden /> Ir al inicio
        </Button>
        <Button className={`${adjustBtn} ml-auto`} onClick={save} disabled={!dirty || saving}>
          <Save className="size-3.5" aria-hidden /> {saving ? "Guardando…" : dirty ? "Guardar ajustes" : "Guardado"}
        </Button>
      </div>
    </div>
  );
}
