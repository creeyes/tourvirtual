"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, ImageOff, Minus, Pencil, Plus } from "lucide-react";
import { AutopilotBar } from "@/components/shared/AutopilotBar";
import { InfoCard } from "@/components/shared/InfoCard";
import { Minimap } from "@/components/shared/Minimap";
import { RoomLabel } from "@/components/shared/RoomLabel";
import { buttonClass, LinkButton } from "@/components/ui/Button";
import { AutopilotController, type AutopilotStatus } from "@/features/autopilot";
import { Narrator } from "@/features/narrator";
import { fileUrl } from "@/lib/fileUrl";
import { imageToScreen, type ImageRect } from "@/lib/imageCoords";
import type { InfoHotspot, NavLink, Room, Tour } from "@/lib/types";
import { ArrowMarker } from "./ArrowMarker";
import { HotspotMarker } from "./HotspotMarker";
import { RoomStrip } from "./RoomStrip";

const WALK_MS = 550;
const MIN_ZOOM = 1;
const MAX_ZOOM = 2.4;

interface PhotoViewerProps {
  tour: Tour;
}

interface ViewportSize {
  width: number;
  height: number;
}

interface CameraState {
  panX: number;
  panY: number;
  zoom: number;
}

interface ExitingScene {
  room: Room;
  originX: number;
  originY: number;
  camera: CameraState;
  animating: boolean;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Calcula las dimensiones exactas del contenedor cover respetando photoWidth / photoHeight. */
function computeCoverSize(room: Room, vp: ViewportSize): { width: number; height: number } {
  const ar = room.photoWidth && room.photoHeight ? room.photoWidth / room.photoHeight : 16 / 9;
  if (vp.width <= 0 || vp.height <= 0) return { width: 1, height: 1 / ar };
  if (vp.width / vp.height > ar) {
    return { width: vp.width, height: vp.width / ar };
  }
  return { width: vp.height * ar, height: vp.height };
}

function clampCamera(cam: CameraState, base: { width: number; height: number }, vp: ViewportSize): CameraState {
  const zoom = clamp(cam.zoom, MIN_ZOOM, MAX_ZOOM);
  const maxX = Math.max(0, (base.width * zoom - vp.width) / 2);
  const maxY = Math.max(0, (base.height * zoom - vp.height) / 2);
  return {
    zoom,
    panX: clamp(cam.panX, -maxX, maxX),
    panY: clamp(cam.panY, -maxY, maxY),
  };
}

/** Encuadre inicial centrado en la flecha principal de la estancia (si tiene). */
function initialCameraForRoom(room: Room, vp: ViewportSize): CameraState {
  const base = computeCoverSize(room, vp);
  const primary = room.linksFrom[0];
  if (!primary) return { panX: 0, panY: 0, zoom: 1 };
  const dx = ((primary.x - 50) / 100) * base.width;
  const dy = ((primary.y - 50) / 100) * base.height;
  return clampCamera({ panX: -dx, panY: -dy, zoom: 1 }, base, vp);
}

export function PhotoViewer({ tour }: PhotoViewerProps) {
  const roomsWithPhoto = useMemo(() => tour.rooms.filter((r) => Boolean(r.photoPath)), [tour.rooms]);
  const [currentRoomId, setCurrentRoomId] = useState<string>(roomsWithPhoto[0]?.id ?? "");
  const [vp, setVp] = useState<ViewportSize>({ width: 0, height: 0 });
  const [camera, setCamera] = useState<CameraState>({ panX: 0, panY: 0, zoom: 1 });
  const [exiting, setExiting] = useState<ExitingScene | null>(null);
  const [enteringScale, setEnteringScale] = useState<number>(1);
  const [smoothPan, setSmoothPan] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState<InfoHotspot | null>(null);
  const [muted, setMuted] = useState(!tour.voiceEnabled);
  const [autopilotStatus, setAutopilotStatus] = useState<AutopilotStatus>("idle");
  const [brokenRoomId, setBrokenRoomId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const walkTimerRef = useRef<number | null>(null);
  const centeredOnceRef = useRef(false);
  const narratorRef = useRef<Narrator | null>(null);
  const autopilotRef = useRef<AutopilotController | null>(null);
  const visitedRoomsRef = useRef<Set<string>>(new Set());
  const currentRoomRef = useRef<Room | null>(null);
  const walkToRoomRef = useRef<(target: Room, originX?: number, originY?: number, silentAuto?: boolean) => void>(
    () => {},
  );

  const currentRoom = roomsWithPhoto.find((r) => r.id === currentRoomId) ?? roomsWithPhoto[0] ?? null;
  const roomById = useMemo(() => new Map(roomsWithPhoto.map((r) => [r.id, r])), [roomsWithPhoto]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const nextVp = { width: rect.width, height: rect.height };
      setVp(nextVp);
      if (!centeredOnceRef.current && currentRoom) {
        centeredOnceRef.current = true;
        setCamera(initialCameraForRoom(currentRoom, nextVp));
      } else if (currentRoom) {
        setCamera((prev) => clampCamera(prev, computeCoverSize(currentRoom, nextVp), nextVp));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [currentRoom]);

  useEffect(() => {
    if (!currentRoom) return;
    const urls = currentRoom.linksFrom
      .map((l) => roomById.get(l.toRoomId)?.photoPath)
      .filter((p): p is string => Boolean(p))
      .map(fileUrl);

    for (const src of urls) {
      const img = new window.Image();
      img.src = src;
    }
  }, [currentRoom, roomById]);

  useEffect(() => {
    return () => {
      if (walkTimerRef.current !== null) window.clearTimeout(walkTimerRef.current);
    };
  }, []);

  const walkToRoom = useCallback(
    (target: Room, originX = 50, originY = 50, fromAutopilot = false) => {
      if (!currentRoom || target.id === currentRoom.id) return;
      if (walkTimerRef.current !== null) window.clearTimeout(walkTimerRef.current);

      setActiveHotspot(null);
      setBrokenRoomId(null);
      setSmoothPan(false);
      setExiting({ room: currentRoom, originX, originY, camera, animating: false });
      setCurrentRoomId(target.id);
      setCamera(initialCameraForRoom(target, vp));
      setEnteringScale(1.08);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setExiting((prev) => (prev ? { ...prev, animating: true } : null));
          setEnteringScale(1);
        });
      });

      walkTimerRef.current = window.setTimeout(() => {
        setExiting(null);
      }, WALK_MS);

      if (!fromAutopilot) {
        narratorRef.current?.unlock();
        if (!visitedRoomsRef.current.has(target.id)) {
          visitedRoomsRef.current.add(target.id);
          void narratorRef.current?.speak({
            audioPath: target.narrationAudioPath,
            text: target.narrationText,
          });
        } else {
          narratorRef.current?.stop();
        }
      }
    },
    [camera, currentRoom, vp],
  );

  useEffect(() => {
    currentRoomRef.current = currentRoom;
    walkToRoomRef.current = walkToRoom;
  }, [currentRoom, walkToRoom]);

  // Inicializar Narrator (único Audio) y AutopilotController.
  useEffect(() => {
    const narrator = new Narrator(!tour.voiceEnabled);
    narratorRef.current = narrator;

    const controller = new AutopilotController({
      getRoomIds: () => roomsWithPhoto.map((r) => r.id),
      secondsPerRoom: tour.autopilotSeconds,
      onStatusChange: (status) => setAutopilotStatus(status),
      onEnterRoom: async (roomId, isFirst) => {
        const target = roomById.get(roomId);
        if (!target) return;
        const curr = currentRoomRef.current;
        if (!isFirst && curr && curr.id !== target.id) {
          const direct = curr.linksFrom.find((l) => l.toRoomId === target.id);
          walkToRoomRef.current(target, direct?.x ?? 50, direct?.y ?? 50, true);
        }
        visitedRoomsRef.current.add(target.id);
        await narrator.speak({
          audioPath: target.narrationAudioPath,
          text: target.narrationText,
        });
      },
    });
    autopilotRef.current = controller;

    return () => {
      controller.dispose();
      narrator.dispose();
      autopilotRef.current = null;
      narratorRef.current = null;
    };
  }, [roomById, roomsWithPhoto, tour.autopilotSeconds, tour.voiceEnabled]);

  // Cualquier clic, toque o tecla pausa el Autopilot y desbloquea la voz en la primera interacción.
  // También atajos de teclado: ←/→ cambiar estancia, Espacio Play/Pausa, M silenciar.
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      narratorRef.current?.unlock();
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-autopilot-control]")) return;
      if (autopilotRef.current?.currentStatus === "running") {
        autopilotRef.current.pause();
        narratorRef.current?.stop();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      narratorRef.current?.unlock();

      if (e.code === "Space") {
        e.preventDefault();
        if (autopilotRef.current?.currentStatus === "running") {
          autopilotRef.current.pause();
          narratorRef.current?.stop();
        } else if (currentRoomRef.current) {
          autopilotRef.current?.start(currentRoomRef.current.id);
        }
        return;
      }

      if (e.code === "KeyM") {
        setMuted((prev) => {
          const next = !prev;
          narratorRef.current?.setMuted(next);
          return next;
        });
        return;
      }

      if (autopilotRef.current?.currentStatus === "running") {
        autopilotRef.current.pause();
        narratorRef.current?.stop();
      }

      if ((e.code === "ArrowRight" || e.code === "ArrowLeft") && currentRoomRef.current && roomsWithPhoto.length > 1) {
        const idx = roomsWithPhoto.findIndex((r) => r.id === currentRoomRef.current?.id);
        if (idx < 0) return;
        const delta = e.code === "ArrowRight" ? 1 : -1;
        const nextRoom = roomsWithPhoto[(idx + delta + roomsWithPhoto.length) % roomsWithPhoto.length];
        const direct = currentRoomRef.current.linksFrom.find((l) => l.toRoomId === nextRoom.id);
        walkToRoomRef.current(nextRoom, direct?.x ?? 50, direct?.y ?? 50, false);
      }
    };

    window.addEventListener("pointerdown", onPointer, { capture: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointer, { capture: true });
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [roomsWithPhoto]);

  if (!currentRoom || !currentRoom.photoPath) {
    return (
      <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">{tour.title}</h1>
        <p className="mt-2 text-sm text-slate-500">Este tour todavía no tiene fotos. Súbelas desde el editor.</p>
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

  const baseSize = computeCoverSize(currentRoom, vp);
  const renderedRect: ImageRect = {
    left: vp.width / 2 - (baseSize.width * camera.zoom) / 2 + camera.panX,
    top: vp.height / 2 - (baseSize.height * camera.zoom) / 2 + camera.panY,
    width: baseSize.width * camera.zoom,
    height: baseSize.height * camera.zoom,
  };

  let offLeftLink: NavLink | null = null;
  let offRightLink: NavLink | null = null;
  if (vp.width > 0) {
    for (const link of currentRoom.linksFrom) {
      const pt = imageToScreen({ x: link.x, y: link.y }, renderedRect);
      if (pt.x < 24 && !offLeftLink) offLeftLink = link;
      if (pt.x > vp.width - 24 && !offRightLink) offRightLink = link;
    }
  }

  function panToLink(link: NavLink) {
    const dx = ((link.x - 50) / 100) * baseSize.width * camera.zoom;
    const dy = ((link.y - 50) / 100) * baseSize.height * camera.zoom;
    setSmoothPan(true);
    setCamera((prev) => clampCamera({ ...prev, panX: -dx, panY: -dy }, baseSize, vp));
  }

  function adjustZoom(delta: number) {
    setSmoothPan(true);
    setCamera((prev) => clampCamera({ ...prev, zoom: prev.zoom + delta }, baseSize, vp));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, a")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Pinch-to-zoom con dos dedos
    if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values());
      pinchRef.current = { dist: Math.hypot(b.x - a.x, b.y - a.y), zoom: camera.zoom };
      dragRef.current = null;
      setSmoothPan(false);
      return;
    }

    // Doble toque en táctil para acercar (1.7x) o resetear (1x)
    if (e.pointerType === "touch") {
      const now = performance.now();
      const prev = lastTapRef.current;
      if (now - prev.time < 300 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 36) {
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        setSmoothPan(true);
        setCamera((c) => clampCamera({ ...c, zoom: c.zoom > 1.15 ? 1 : 1.7 }, baseSize, vp));
        return;
      }
      lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
    }

    setSmoothPan(false);
    dragRef.current = { startX: e.clientX, startY: e.clientY, panX: camera.panX, panY: camera.panY };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchRef.current && pinchRef.current.dist > 10) {
      const [a, b] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const nextZoom = pinchRef.current.zoom * (dist / pinchRef.current.dist);
      setCamera((prev) => clampCamera({ ...prev, zoom: nextZoom }, baseSize, vp));
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;
    const next = {
      zoom: camera.zoom,
      panX: drag.panX + (e.clientX - drag.startX),
      panY: drag.panY + (e.clientY - drag.startY),
    };
    setCamera(clampCamera(next, baseSize, vp));
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragRef.current = null;
    }
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    setSmoothPan(false);
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setCamera((prev) => clampCamera({ ...prev, zoom: prev.zoom + delta }, baseSize, vp));
  }

  const exitingBase = exiting ? computeCoverSize(exiting.room, vp) : null;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-950 select-none">
      {/* Barra superior flotante */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-2">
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
          <RoomLabel name={currentRoom.name} />
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <AutopilotBar
            status={autopilotStatus}
            muted={muted}
            roomName={currentRoom.name}
            autopilotNote={currentRoom.autopilotNote}
            onToggleAutopilot={() => {
              narratorRef.current?.unlock();
              if (autopilotStatus === "running") {
                autopilotRef.current?.pause();
                narratorRef.current?.stop();
              } else {
                autopilotRef.current?.start(currentRoom.id);
              }
            }}
            onToggleMute={() => {
              narratorRef.current?.unlock();
              const next = !muted;
              setMuted(next);
              narratorRef.current?.setMuted(next);
            }}
          />
          <div className="hidden items-center rounded-full bg-white/90 p-1 shadow-md ring-1 ring-slate-900/5 backdrop-blur sm:flex">
            <button
              type="button"
              onClick={() => adjustZoom(-0.3)}
              disabled={camera.zoom <= MIN_ZOOM}
              aria-label="Alejar"
              className="grid size-9 place-items-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => adjustZoom(0.3)}
              disabled={camera.zoom >= MAX_ZOOM}
              aria-label="Acercar"
              className="grid size-9 place-items-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
          <Link
            href={`/editor/${tour.slug}`}
            aria-label="Abrir editor"
            title="Editar tour"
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

      {/* Escenario del visor (cover + pan + zoom moviendo el contenedor con aspect-ratio exacto) */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="relative size-full cursor-grab overflow-hidden touch-none active:cursor-grabbing"
      >
        {/* Capa actual */}
        <div
          style={{
            width: baseSize.width,
            height: baseSize.height,
            transform: `translate(-50%, -50%) translate3d(${camera.panX}px, ${camera.panY}px, 0) scale(${camera.zoom * enteringScale})`,
            transition: exiting
              ? `transform ${WALK_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
              : smoothPan
                ? "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)"
                : "none",
          }}
          className="absolute left-1/2 top-1/2 will-change-transform"
        >
          <Image
            key={`${currentRoom.id}-${autopilotStatus === "running" ? "kb" : "still"}`}
            src={fileUrl(currentRoom.photoPath)}
            alt={currentRoom.name}
            fill
            unoptimized
            priority
            draggable={false}
            sizes="100vw"
            onError={() => setBrokenRoomId(currentRoom.id)}
            style={
              autopilotStatus === "running"
                ? { animationDuration: `${Math.max(4, tour.autopilotSeconds + 2)}s` }
                : undefined
            }
            className={`object-cover ${autopilotStatus === "running" ? "animate-ken-burns" : ""}`}
          />

          {brokenRoomId === currentRoom.id && (
            <div className="absolute inset-0 grid place-items-center bg-slate-100 p-6 text-center">
              <div className="max-w-xs rounded-2xl bg-white p-5 shadow-md">
                <ImageOff className="mx-auto size-8 text-slate-400" aria-hidden />
                <p className="mt-2 text-sm font-semibold text-slate-800">No se pudo cargar esta foto</p>
                <p className="mt-1 text-xs text-slate-500">El archivo puede haberse borrado o estar dañado.</p>
                <LinkButton href={`/editor/${tour.slug}`} variant="secondary" className="mt-4">
                  Ir al editor
                </LinkButton>
              </div>
            </div>
          )}

          {/* Flechas ancladas al % exacto del contenedor de la foto */}
          {currentRoom.linksFrom.map((link) => {
            const target = roomById.get(link.toRoomId);
            if (!target) return null;
            return (
              <div
                key={link.id}
                style={{ left: `${link.x}%`, top: `${link.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2"
              >
                <ArrowMarker
                  arrow={link.arrow}
                  label={link.label ?? target.name}
                  onClick={() => walkToRoom(target, link.x, link.y)}
                />
              </div>
            );
          })}

          {/* Puntos de info anclados al % exacto del contenedor de la foto */}
          {currentRoom.hotspots.map((hotspot) => {
            if (hotspot.x === null || hotspot.y === null) return null;
            return (
              <div
                key={hotspot.id}
                style={{ left: `${hotspot.x}%`, top: `${hotspot.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2"
              >
                <HotspotMarker
                  title={hotspot.title}
                  selected={activeHotspot?.id === hotspot.id}
                  onClick={() => setActiveHotspot(hotspot)}
                />
              </div>
            );
          })}
        </div>

        {/* Capa saliente (zoom focal hacia la flecha 1 → 1.6 + crossfade) */}
        {exiting && exiting.room.photoPath && exitingBase && (
          <div
            style={{
              width: exitingBase.width,
              height: exitingBase.height,
              transform: `translate(-50%, -50%) translate3d(${exiting.camera.panX}px, ${exiting.camera.panY}px, 0)`,
            }}
            className="pointer-events-none absolute left-1/2 top-1/2"
          >
            <div
              style={{
                transformOrigin: `${exiting.originX}% ${exiting.originY}%`,
                transform: `scale(${exiting.animating ? exiting.camera.zoom * 1.6 : exiting.camera.zoom})`,
                opacity: exiting.animating ? 0 : 1,
                transition: `transform ${WALK_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${WALK_MS}ms ease-out`,
              }}
              className="relative size-full will-change-transform"
            >
              <Image
                src={fileUrl(exiting.room.photoPath)}
                alt=""
                fill
                unoptimized
                draggable={false}
                sizes="100vw"
                className="object-cover"
              />
            </div>
          </div>
        )}
      </div>

      {/* Pistas en el borde para flechas fuera de pantalla (móvil vertical) */}
      {offLeftLink && (
        <button
          type="button"
          onClick={() => panToLink(offLeftLink)}
          aria-label="Ver paso a la izquierda"
          className="fixed left-2 top-1/2 z-20 inline-flex min-h-11 -translate-y-1/2 items-center gap-1 rounded-full bg-white/90 px-3 py-2 text-xs font-semibold text-slate-800 shadow-lg ring-1 ring-slate-900/5 backdrop-blur hover:bg-white"
        >
          <ChevronLeft className="size-4 text-brand-600" aria-hidden />
          <span className="max-w-24 truncate">
            {offLeftLink.label ?? roomById.get(offLeftLink.toRoomId)?.name ?? "Paso"}
          </span>
        </button>
      )}
      {offRightLink && (
        <button
          type="button"
          onClick={() => panToLink(offRightLink)}
          aria-label="Ver paso a la derecha"
          className="fixed right-2 top-1/2 z-20 inline-flex min-h-11 -translate-y-1/2 items-center gap-1 rounded-full bg-white/90 px-3 py-2 text-xs font-semibold text-slate-800 shadow-lg ring-1 ring-slate-900/5 backdrop-blur hover:bg-white"
        >
          <span className="max-w-24 truncate">
            {offRightLink.label ?? roomById.get(offRightLink.toRoomId)?.name ?? "Paso"}
          </span>
          <ChevronRight className="size-4 text-brand-600" aria-hidden />
        </button>
      )}

      {/* Minimapa colapsable */}
      <Minimap
        floorplanPath={tour.floorplanPath}
        rooms={roomsWithPhoto
          .filter((r): r is Room & { planX: number; planY: number } => r.planX !== null && r.planY !== null)
          .map((r) => ({ id: r.id, name: r.name, x: r.planX, y: r.planY }))}
        currentRoomId={currentRoom.id}
        onSelectRoom={(roomId) => {
          const target = roomById.get(roomId);
          if (!target) return;
          const direct = currentRoom.linksFrom.find((l) => l.toRoomId === roomId);
          walkToRoom(target, direct?.x ?? 50, direct?.y ?? 50);
        }}
      />

      {/* Tarjeta de punto de información (panel lateral en PC, bottom-sheet en móvil) */}
      <InfoCard hotspot={activeHotspot} onClose={() => setActiveHotspot(null)} />

      {/* Tira de miniaturas colapsable */}
      <RoomStrip
        rooms={roomsWithPhoto}
        currentRoomId={currentRoom.id}
        onSelect={(room) => walkToRoom(room, 50, 50)}
      />
    </div>
  );
}
