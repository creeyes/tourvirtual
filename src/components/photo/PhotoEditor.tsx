"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Eye, Image as ImageIcon, Info, Map as MapIcon, MousePointerClick, Navigation, Save } from "lucide-react";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button, LinkButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Toast } from "@/components/ui/Toast";
import { fileUrl } from "@/lib/fileUrl";
import { screenToImage } from "@/lib/imageCoords";
import type { InfoHotspot, NavLink, Room, Tour } from "@/lib/types";
import { ArrowMarker } from "./ArrowMarker";
import { FloorplanEditor } from "./FloorplanEditor";
import { HotspotFormPanel } from "./HotspotFormPanel";
import { HotspotMarker } from "./HotspotMarker";
import { LinkFormPanel } from "./LinkFormPanel";
import { RoomListSidebar } from "./RoomListSidebar";
import { RoomNarrationPanel } from "./RoomNarrationPanel";

interface PhotoEditorProps {
  initialTour: Tour;
}

type EditorTab = "photos" | "plan";
type PlaceTool = "link" | "hotspot";

interface DraggingItem {
  kind: PlaceTool;
  id: string;
  pointerId: number;
}

export function PhotoEditor({ initialTour }: PhotoEditorProps) {
  const [title, setTitle] = useState<string>(initialTour.title);
  const [rooms, setRooms] = useState<Room[]>(initialTour.rooms);
  const [floorplanPath, setFloorplanPath] = useState<string | null>(initialTour.floorplanPath);
  const [autopilotSeconds, setAutopilotSeconds] = useState<number>(initialTour.autopilotSeconds);
  const [ttsStatus, setTtsStatus] = useState<{ available: boolean; provider: "openai" | "elevenlabs" | null }>({
    available: false,
    provider: null,
  });
  const [tab, setTab] = useState<EditorTab>("photos");
  const [tool, setTool] = useState<PlaceTool>("link");
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(initialTour.rooms[0]?.id ?? null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [uploadingText, setUploadingText] = useState<string | null>(null);
  const [dragFileOver, setDragFileOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);

  const imgRef = useRef<HTMLImageElement>(null);
  const draggingRef = useRef<DraggingItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const saveRef = useRef<() => Promise<void>>(async () => {});

  function showToast(msg: string) {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null;
  const otherRooms = selectedRoom ? rooms.filter((r) => r.id !== selectedRoom.id) : [];
  const selectedLink = selectedRoom?.linksFrom.find((l) => l.id === selectedLinkId) ?? null;
  const selectedHotspot = selectedRoom?.hotspots.find((h) => h.id === selectedHotspotId) ?? null;

  useEffect(() => {
    let active = true;
    fetch("/api/tts/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { available: boolean; provider: "openai" | "elevenlabs" | null } | null) => {
        if (active && data) setTtsStatus(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (dirty && !saving) void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dirty, saving]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function markDirty() {
    setDirty(true);
    setSavedNotice(false);
  }

  /** Subida en streaming de cada foto (un archivo por petición, nunca formData). */
  async function handleUploadFiles(files: FileList) {
    setError(null);
    const list = Array.from(files);
    let firstCreatedId: string | null = null;

    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      setUploadingText(`Subiendo foto ${i + 1} de ${list.length}…`);
      const params = new URLSearchParams({ type: "photo", filename: file.name });
      const res = await fetch(`/api/tours/${initialTour.slug}/upload?${params.toString()}`, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      }).catch(() => null);

      if (!res?.ok) {
        setError(`No se pudo subir «${file.name}». Comprueba que sea una imagen válida.`);
        continue;
      }

      const created = (await res.json()) as Room;
      if (!firstCreatedId) firstCreatedId = created.id;
      setRooms((prev) => [...prev, created]);
    }

    setUploadingText(null);
    if (firstCreatedId && !selectedRoomId) {
      setSelectedRoomId(firstCreatedId);
    }
    if (firstCreatedId) {
      showToast(list.length === 1 ? "Foto subida" : `${list.length} fotos subidas`);
    }
  }

  function handleRenameRoom(roomId: string, name: string) {
    setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, name } : r)));
    markDirty();
  }

  function handleReorderRooms(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= rooms.length || fromIndex === toIndex) return;
    setRooms((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next.map((r, order) => ({ ...r, order }));
    });
    markDirty();
  }

  function handleSetRoomPlanPosition(roomId: string, x: number | null, y: number | null) {
    setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, planX: x, planY: y } : r)));
    markDirty();
  }

  function handleChangeRoomNarration(
    roomId: string,
    patch: Partial<Pick<Room, "narrationText" | "autopilotNote" | "narrationAudioPath">>,
  ) {
    setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, ...patch } : r)));
    if (patch.narrationText !== undefined || patch.autopilotNote !== undefined) {
      markDirty();
    }
    if (patch.narrationAudioPath) {
      showToast("Voz IA generada");
    }
  }

  async function handleConfirmDeleteRoom() {
    if (!roomToDelete) return;
    setDeletingRoom(true);
    setError(null);
    const res = await fetch(`/api/tours/${initialTour.slug}/rooms/${roomToDelete.id}`, {
      method: "DELETE",
    }).catch(() => null);
    setDeletingRoom(false);

    if (!res || (!res.ok && res.status !== 404)) {
      setError("No se pudo eliminar la estancia.");
      return;
    }

    const removedId = roomToDelete.id;
    setRoomToDelete(null);
    setRooms((prev) => {
      const next = prev
        .filter((r) => r.id !== removedId)
        .map((r, order) => ({
          ...r,
          order,
          linksFrom: r.linksFrom.filter((l) => l.toRoomId !== removedId),
        }));
      if (selectedRoomId === removedId) {
        setSelectedRoomId(next[0]?.id ?? null);
        setSelectedLinkId(null);
        setSelectedHotspotId(null);
      }
      return next;
    });
  }

  /** Clic sobre la foto → screenToImage con el rect de la imagen → nueva flecha o punto de info. */
  function handleImageClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!selectedRoom || !imgRef.current) return;
    const pt = screenToImage({ x: e.clientX, y: e.clientY }, imgRef.current.getBoundingClientRect());
    if (!pt) return;
    const x = Math.round(pt.x * 10) / 10;
    const y = Math.round(pt.y * 10) / 10;

    if (tool === "hotspot") {
      const newHotspot: InfoHotspot = {
        id: `tmp-${crypto.randomUUID().slice(0, 8)}`,
        tourId: initialTour.id,
        roomId: selectedRoom.id,
        title: "Punto de interés",
        body: null,
        imagePath: null,
        icon: "info",
        x,
        y,
        position: null,
      };
      setError(null);
      setRooms((prev) =>
        prev.map((r) => (r.id === selectedRoom.id ? { ...r, hotspots: [...r.hotspots, newHotspot] } : r)),
      );
      setSelectedLinkId(null);
      setSelectedHotspotId(newHotspot.id);
      markDirty();
      return;
    }

    if (otherRooms.length === 0) {
      setError("Sube al menos 2 fotos para poder conectar estancias con flechas.");
      return;
    }

    const currentIdx = rooms.findIndex((r) => r.id === selectedRoom.id);
    const defaultTarget = rooms[(currentIdx + 1) % rooms.length];
    const newLink: NavLink = {
      id: `tmp-${crypto.randomUUID().slice(0, 8)}`,
      fromRoomId: selectedRoom.id,
      toRoomId: defaultTarget.id,
      x,
      y,
      arrow: "STRAIGHT",
      label: null,
    };

    setError(null);
    setRooms((prev) =>
      prev.map((r) => (r.id === selectedRoom.id ? { ...r, linksFrom: [...r.linksFrom, newLink] } : r)),
    );
    setSelectedHotspotId(null);
    setSelectedLinkId(newLink.id);
    markDirty();
  }

  function updateSelectedLink(patch: Partial<Pick<NavLink, "toRoomId" | "arrow" | "label" | "x" | "y">>) {
    if (!selectedRoom || !selectedLinkId) return;
    setRooms((prev) =>
      prev.map((r) =>
        r.id === selectedRoom.id
          ? { ...r, linksFrom: r.linksFrom.map((l) => (l.id === selectedLinkId ? { ...l, ...patch } : l)) }
          : r,
      ),
    );
    markDirty();
  }

  function deleteSelectedLink() {
    if (!selectedRoom || !selectedLinkId) return;
    setRooms((prev) =>
      prev.map((r) =>
        r.id === selectedRoom.id ? { ...r, linksFrom: r.linksFrom.filter((l) => l.id !== selectedLinkId) } : r,
      ),
    );
    setSelectedLinkId(null);
    markDirty();
  }

  function updateSelectedHotspot(patch: Partial<Pick<InfoHotspot, "title" | "body" | "imagePath">>) {
    if (!selectedRoom || !selectedHotspotId) return;
    setRooms((prev) =>
      prev.map((r) =>
        r.id === selectedRoom.id
          ? { ...r, hotspots: r.hotspots.map((h) => (h.id === selectedHotspotId ? { ...h, ...patch } : h)) }
          : r,
      ),
    );
    markDirty();
  }

  function deleteSelectedHotspot() {
    if (!selectedRoom || !selectedHotspotId) return;
    setRooms((prev) =>
      prev.map((r) =>
        r.id === selectedRoom.id ? { ...r, hotspots: r.hotspots.filter((h) => h.id !== selectedHotspotId) } : r,
      ),
    );
    setSelectedHotspotId(null);
    markDirty();
  }

  function handleItemPointerDown(kind: PlaceTool, id: string, e: React.PointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (kind === "link") {
      setSelectedLinkId(id);
      setSelectedHotspotId(null);
    } else {
      setSelectedHotspotId(id);
      setSelectedLinkId(null);
    }
    draggingRef.current = { kind, id, pointerId: e.pointerId };
  }

  function handleCanvasPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = draggingRef.current;
    if (!drag || !selectedRoom || !imgRef.current) return;
    const pt = screenToImage({ x: e.clientX, y: e.clientY }, imgRef.current.getBoundingClientRect());
    if (!pt) return;
    const x = Math.round(pt.x * 10) / 10;
    const y = Math.round(pt.y * 10) / 10;

    setRooms((prev) =>
      prev.map((r) => {
        if (r.id !== selectedRoom.id) return r;
        if (drag.kind === "link") {
          return { ...r, linksFrom: r.linksFrom.map((l) => (l.id === drag.id ? { ...l, x, y } : l)) };
        }
        return { ...r, hotspots: r.hotspots.map((h) => (h.id === drag.id ? { ...h, x, y } : h)) };
      }),
    );
    markDirty();
  }

  function handleCanvasPointerUp() {
    draggingRef.current = null;
  }

  /** Guarda título, estancias (nombres, orden, plano, voz), flechas y puntos de info en bloque. */
  async function handleSave() {
    if (!title.trim()) {
      setError("El título del proyecto no puede estar vacío.");
      return;
    }
    if (rooms.some((r) => !r.name.trim())) {
      setError("Todas las estancias deben tener un nombre.");
      return;
    }
    if (rooms.some((r) => r.hotspots.some((h) => !h.title.trim()))) {
      setError("Todos los puntos de información deben tener un título.");
      return;
    }

    setSaving(true);
    setError(null);

    const roomsPayload = {
      rooms: rooms.map((r, order) => ({
        id: r.id,
        name: r.name.trim(),
        order,
        planX: r.planX,
        planY: r.planY,
        narrationText: r.narrationText,
        autopilotNote: r.autopilotNote,
      })),
    };
    const linksPayload = {
      links: rooms.flatMap((r) =>
        r.linksFrom.map((l) => ({
          fromRoomId: r.id,
          toRoomId: l.toRoomId,
          x: l.x,
          y: l.y,
          arrow: l.arrow,
          label: l.label,
        })),
      ),
    };
    const hotspotsPayload = {
      hotspots: rooms.flatMap((r) =>
        r.hotspots.map((h) => ({
          roomId: r.id,
          title: h.title.trim(),
          body: h.body,
          imagePath: h.imagePath,
          icon: h.icon || "info",
          x: h.x,
          y: h.y,
        })),
      ),
    };

    const resTour = await fetch(`/api/tours/${initialTour.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim(), autopilotSeconds }),
    }).catch(() => null);
    if (!resTour?.ok) {
      setSaving(false);
      setError("Error al guardar la configuración del proyecto.");
      return;
    }

    if (rooms.length > 0) {
      const resRooms = await fetch(`/api/tours/${initialTour.slug}/rooms`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(roomsPayload),
      }).catch(() => null);
      if (!resRooms?.ok) {
        setSaving(false);
        setError("Error al guardar las estancias.");
        return;
      }
    }

    const resLinks = await fetch(`/api/tours/${initialTour.slug}/links`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(linksPayload),
    }).catch(() => null);
    if (!resLinks?.ok) {
      setSaving(false);
      setError("Error al guardar las flechas.");
      return;
    }

    const resHotspots = await fetch(`/api/tours/${initialTour.slug}/hotspots`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(hotspotsPayload),
    }).catch(() => null);

    setSaving(false);
    if (!resHotspots?.ok) {
      setError("Error al guardar los puntos de información.");
      return;
    }

    const updatedTour = (await resHotspots.json()) as Tour;
    setTitle(updatedTour.title);
    setRooms(updatedTour.rooms);
    setFloorplanPath(updatedTour.floorplanPath);
    setSelectedLinkId(null);
    setSelectedHotspotId(null);
    setDirty(false);
    setSavedNotice(true);
    showToast("Cambios guardados");
  }

  useEffect(() => {
    saveRef.current = handleSave;
  });

  function handleFileDragOver(e: React.DragEvent<HTMLElement>) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    setDragFileOver(true);
  }

  function handleFileDrop(e: React.DragEvent<HTMLElement>) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    setDragFileOver(false);
    if (tab === "photos" && e.dataTransfer.files.length > 0) {
      void handleUploadFiles(e.dataTransfer.files);
    }
  }

  const roomNameById = new Map(rooms.map((r) => [r.id, r.name]));

  return (
    <>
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

      <main
        onDragOver={handleFileDragOver}
        onDragLeave={() => setDragFileOver(false)}
        onDrop={handleFileDrop}
        className={`mx-auto w-full max-w-6xl flex-1 px-4 pb-12 pt-5 transition-colors ${
          dragFileOver && tab === "photos" ? "bg-brand-50/40" : ""
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <input
              type="text"
              value={title}
              maxLength={120}
              aria-label="Título del proyecto"
              onChange={(e) => {
                setTitle(e.target.value);
                markDirty();
              }}
              className="min-w-0 max-w-md flex-1 rounded-xl border border-transparent bg-transparent px-2 py-1 text-xl font-semibold tracking-tight text-slate-900 hover:border-slate-200 focus:border-brand-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            {dirty && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                Cambios sin guardar
              </span>
            )}
            <div role="tablist" aria-label="Secciones del editor" className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "photos"}
                onClick={() => setTab("photos")}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  tab === "photos" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ImageIcon className="size-3.5" aria-hidden /> Fotos
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "plan"}
                onClick={() => setTab("plan")}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  tab === "plan" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <MapIcon className="size-3.5" aria-hidden /> Plano
              </button>
            </div>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5">
          {tab === "plan" ? (
            <FloorplanEditor
              tourSlug={initialTour.slug}
              floorplanPath={floorplanPath}
              rooms={rooms}
              selectedRoomId={selectedRoom?.id ?? null}
              onSelectRoom={(id) => setSelectedRoomId(id)}
              onFloorplanUploaded={(path) => setFloorplanPath(path)}
              onSetRoomPosition={handleSetRoomPlanPosition}
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-[290px_1fr]">
              <RoomListSidebar
                rooms={rooms}
                selectedRoomId={selectedRoom?.id ?? null}
                uploadingText={uploadingText}
                onSelect={(id) => {
                  setSelectedRoomId(id);
                  setSelectedLinkId(null);
                  setSelectedHotspotId(null);
                }}
                onUploadFiles={handleUploadFiles}
                onRename={handleRenameRoom}
                onReorder={handleReorderRooms}
                onRequestDelete={setRoomToDelete}
              />

              <section className="space-y-4">
                {!selectedRoom || !selectedRoom.photoPath ? (
                  <div className="grid min-h-80 place-items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
                    <div className="max-w-sm">
                      <MousePointerClick className="mx-auto size-10 text-slate-300" strokeWidth={1.5} aria-hidden />
                      <h2 className="mt-3 text-base font-semibold text-slate-800">Sin foto seleccionada</h2>
                      <p className="mt-1 text-sm text-slate-500">
                        Pulsa «Subir fotos» para añadir las estancias de la casa y empezar a colocar flechas y puntos.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-2 sm:p-3">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                        <div className="inline-flex rounded-xl bg-white p-1 shadow-xs ring-1 ring-slate-200/80">
                          <button
                            type="button"
                            onClick={() => setTool("link")}
                            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                              tool === "link"
                                ? "bg-brand-600 text-white shadow-xs"
                                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                          >
                            <Navigation className="size-3.5" aria-hidden /> Flecha de paso
                          </button>
                          <button
                            type="button"
                            onClick={() => setTool("hotspot")}
                            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                              tool === "hotspot"
                                ? "bg-brand-600 text-white shadow-xs"
                                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                          >
                            <Info className="size-3.5" aria-hidden /> Punto de info
                          </button>
                        </div>
                        <p className="text-xs text-slate-500">
                          {tool === "link"
                            ? "Haz clic en la foto para añadir una flecha. Arrastra para mover."
                            : "Haz clic en la foto para añadir un punto «i». Arrastra para mover."}
                        </p>
                      </div>

                      <div className="flex justify-center overflow-hidden rounded-xl bg-slate-900/5">
                        <div
                          onClick={handleImageClick}
                          onPointerMove={handleCanvasPointerMove}
                          onPointerUp={handleCanvasPointerUp}
                          onPointerCancel={handleCanvasPointerUp}
                          className="relative inline-block max-w-full cursor-crosshair select-none overflow-hidden rounded-xl touch-none"
                        >
                          <Image
                            ref={imgRef}
                            src={fileUrl(selectedRoom.photoPath)}
                            alt={selectedRoom.name}
                            width={selectedRoom.photoWidth ?? 1600}
                            height={selectedRoom.photoHeight ?? 900}
                            unoptimized
                            draggable={false}
                            className="block max-h-[68vh] h-auto w-auto max-w-full"
                          />

                          {selectedRoom.linksFrom.map((link) => (
                            <div
                              key={link.id}
                              style={{ left: `${link.x}%`, top: `${link.y}%` }}
                              className="absolute -translate-x-1/2 -translate-y-1/2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <ArrowMarker
                                arrow={link.arrow}
                                label={link.label ?? roomNameById.get(link.toRoomId) ?? null}
                                selected={link.id === selectedLinkId}
                                onPointerDown={(e) => handleItemPointerDown("link", link.id, e)}
                                onClick={() => {
                                  setSelectedLinkId(link.id);
                                  setSelectedHotspotId(null);
                                }}
                              />
                            </div>
                          ))}

                          {selectedRoom.hotspots.map((hotspot) => {
                            if (hotspot.x === null || hotspot.y === null) return null;
                            return (
                              <div
                                key={hotspot.id}
                                style={{ left: `${hotspot.x}%`, top: `${hotspot.y}%` }}
                                className="absolute -translate-x-1/2 -translate-y-1/2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <HotspotMarker
                                  title={hotspot.title}
                                  selected={hotspot.id === selectedHotspotId}
                                  onPointerDown={(e) => handleItemPointerDown("hotspot", hotspot.id, e)}
                                  onClick={() => {
                                    setSelectedHotspotId(hotspot.id);
                                    setSelectedLinkId(null);
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {selectedLink && otherRooms.length > 0 && (
                      <LinkFormPanel
                        link={selectedLink}
                        otherRooms={otherRooms}
                        onChange={updateSelectedLink}
                        onDelete={deleteSelectedLink}
                        onClose={() => setSelectedLinkId(null)}
                      />
                    )}

                    {selectedHotspot && (
                      <HotspotFormPanel
                        tourSlug={initialTour.slug}
                        hotspot={selectedHotspot}
                        onChange={updateSelectedHotspot}
                        onDelete={deleteSelectedHotspot}
                        onClose={() => setSelectedHotspotId(null)}
                      />
                    )}

                    <RoomNarrationPanel
                      room={selectedRoom}
                      autopilotSeconds={autopilotSeconds}
                      ttsStatus={ttsStatus}
                      onChangeRoom={(patch) => handleChangeRoomNarration(selectedRoom.id, patch)}
                      onChangeAutopilotSeconds={(secs) => {
                        setAutopilotSeconds(secs);
                        markDirty();
                      }}
                    />
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      </main>

      <Toast message={toast} />

      <ConfirmDialog
        open={Boolean(roomToDelete)}
        title="¿Eliminar esta estancia?"
        description={`Se borrará «${roomToDelete?.name ?? ""}», su foto y los elementos que contiene.`}
        confirmLabel="Eliminar"
        busy={deletingRoom}
        onConfirm={handleConfirmDeleteRoom}
        onCancel={() => setRoomToDelete(null)}
      />
    </>
  );
}
