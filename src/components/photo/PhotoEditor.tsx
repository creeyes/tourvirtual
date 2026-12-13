"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Eye, MousePointerClick, Save } from "lucide-react";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button, LinkButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ModeBadge } from "@/components/ui/ModeBadge";
import { fileUrl } from "@/lib/fileUrl";
import { screenToImage } from "@/lib/imageCoords";
import type { NavLink, Room, Tour } from "@/lib/types";
import { ArrowMarker } from "./ArrowMarker";
import { LinkFormPanel } from "./LinkFormPanel";
import { RoomListSidebar } from "./RoomListSidebar";

interface PhotoEditorProps {
  initialTour: Tour;
}

interface DraggingLink {
  id: string;
  pointerId: number;
  moved: boolean;
}

export function PhotoEditor({ initialTour }: PhotoEditorProps) {
  const [rooms, setRooms] = useState<Room[]>(initialTour.rooms);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(initialTour.rooms[0]?.id ?? null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [uploadingText, setUploadingText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);

  const imgRef = useRef<HTMLImageElement>(null);
  const draggingRef = useRef<DraggingLink | null>(null);

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null;
  const otherRooms = selectedRoom ? rooms.filter((r) => r.id !== selectedRoom.id) : [];
  const selectedLink = selectedRoom?.linksFrom.find((l) => l.id === selectedLinkId) ?? null;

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
      }
      return next;
    });
  }

  /** Clic sobre la foto → screenToImage con el rect de la imagen → nueva flecha de paso. */
  function handleImageClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!selectedRoom || !imgRef.current) return;
    if (otherRooms.length === 0) {
      setError("Sube al menos 2 fotos para poder conectar estancias con flechas.");
      return;
    }

    const pt = screenToImage({ x: e.clientX, y: e.clientY }, imgRef.current.getBoundingClientRect());
    if (!pt) return;

    const currentIdx = rooms.findIndex((r) => r.id === selectedRoom.id);
    const defaultTarget = rooms[(currentIdx + 1) % rooms.length];
    const newLink: NavLink = {
      id: `tmp-${crypto.randomUUID().slice(0, 8)}`,
      fromRoomId: selectedRoom.id,
      toRoomId: defaultTarget.id,
      x: Math.round(pt.x * 10) / 10,
      y: Math.round(pt.y * 10) / 10,
      arrow: "STRAIGHT",
      label: null,
    };

    setError(null);
    setRooms((prev) =>
      prev.map((r) => (r.id === selectedRoom.id ? { ...r, linksFrom: [...r.linksFrom, newLink] } : r)),
    );
    setSelectedLinkId(newLink.id);
    markDirty();
  }

  function updateSelectedLink(patch: Partial<Pick<NavLink, "toRoomId" | "arrow" | "label" | "x" | "y">>) {
    if (!selectedRoom || !selectedLinkId) return;
    setRooms((prev) =>
      prev.map((r) =>
        r.id === selectedRoom.id
          ? {
              ...r,
              linksFrom: r.linksFrom.map((l) => (l.id === selectedLinkId ? { ...l, ...patch } : l)),
            }
          : r,
      ),
    );
    markDirty();
  }

  function deleteSelectedLink() {
    if (!selectedRoom || !selectedLinkId) return;
    setRooms((prev) =>
      prev.map((r) =>
        r.id === selectedRoom.id
          ? { ...r, linksFrom: r.linksFrom.filter((l) => l.id !== selectedLinkId) }
          : r,
      ),
    );
    setSelectedLinkId(null);
    markDirty();
  }

  function handleMarkerPointerDown(link: NavLink, e: React.PointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedLinkId(link.id);
    draggingRef.current = { id: link.id, pointerId: e.pointerId, moved: false };
  }

  function handleCanvasPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = draggingRef.current;
    if (!drag || !selectedRoom || !imgRef.current) return;
    const pt = screenToImage({ x: e.clientX, y: e.clientY }, imgRef.current.getBoundingClientRect());
    if (!pt) return;
    drag.moved = true;
    const x = Math.round(pt.x * 10) / 10;
    const y = Math.round(pt.y * 10) / 10;
    setRooms((prev) =>
      prev.map((r) =>
        r.id === selectedRoom.id
          ? { ...r, linksFrom: r.linksFrom.map((l) => (l.id === drag.id ? { ...l, x, y } : l)) }
          : r,
      ),
    );
    markDirty();
  }

  function handleCanvasPointerUp() {
    draggingRef.current = null;
  }

  /** Guarda nombres, orden y flechas en bloque en la API. */
  async function handleSave() {
    if (rooms.some((r) => !r.name.trim())) {
      setError("Todas las estancias deben tener un nombre.");
      return;
    }

    setSaving(true);
    setError(null);

    const roomsPayload = {
      rooms: rooms.map((r, order) => ({ id: r.id, name: r.name.trim(), order })),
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

    const resRooms =
      rooms.length > 0
        ? await fetch(`/api/tours/${initialTour.slug}/rooms`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(roomsPayload),
          }).catch(() => null)
        : new Response(null, { status: 200 });

    if (!resRooms?.ok) {
      setSaving(false);
      setError("Error al guardar las estancias.");
      return;
    }

    const resLinks = await fetch(`/api/tours/${initialTour.slug}/links`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(linksPayload),
    }).catch(() => null);

    setSaving(false);
    if (!resLinks?.ok) {
      setError("Error al guardar las flechas.");
      return;
    }

    const updatedTour = (await resLinks.json()) as Tour;
    setRooms(updatedTour.rooms);
    setSelectedLinkId(null);
    setDirty(false);
    setSavedNotice(true);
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">{initialTour.title}</h1>
            <ModeBadge mode={initialTour.mode} />
          </div>
          {dirty && (
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
              Cambios sin guardar
            </span>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-[290px_1fr]">
          <RoomListSidebar
            rooms={rooms}
            selectedRoomId={selectedRoom?.id ?? null}
            uploadingText={uploadingText}
            onSelect={(id) => {
              setSelectedRoomId(id);
              setSelectedLinkId(null);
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
                    Pulsa «Subir fotos» para añadir las estancias de la casa y empezar a colocar flechas de paso.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-2 sm:p-3">
                  <p className="mb-2 flex items-center gap-1.5 px-1 text-xs text-slate-500">
                    <MousePointerClick className="size-3.5 text-brand-600" aria-hidden />
                    Haz clic sobre la foto para colocar una flecha de paso. Arrastra una flecha para recolocarla.
                  </p>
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
                            onPointerDown={(e) => handleMarkerPointerDown(link, e)}
                            onClick={() => setSelectedLinkId(link.id)}
                          />
                        </div>
                      ))}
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
              </>
            )}
          </section>
        </div>
      </main>

      <ConfirmDialog
        open={Boolean(roomToDelete)}
        title="¿Eliminar esta estancia?"
        description={`Se borrará «${roomToDelete?.name ?? ""}», su foto y las flechas que conectan con ella.`}
        confirmLabel="Eliminar"
        busy={deletingRoom}
        onConfirm={handleConfirmDeleteRoom}
        onCancel={() => setRoomToDelete(null)}
      />
    </>
  );
}
