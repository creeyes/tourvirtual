"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ImagePlus, MapPin, MapPinOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { fileUrl } from "@/lib/fileUrl";
import { screenToImage } from "@/lib/imageCoords";
import type { Room } from "@/lib/types";

interface FloorplanEditorProps {
  tourSlug: string;
  floorplanPath: string | null;
  rooms: Room[];
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  onFloorplanUploaded: (path: string) => void;
  onSetRoomPosition: (roomId: string, x: number | null, y: number | null) => void;
}

/** Pestaña «Plano» del editor: subir imagen del plano y situar cada estancia haciendo clic. */
export function FloorplanEditor({
  tourSlug,
  floorplanPath,
  rooms,
  selectedRoomId,
  onSelectRoom,
  onFloorplanUploaded,
  onSetRoomPosition,
}: FloorplanEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null;

  async function handlePlanUpload(file: File) {
    setUploading(true);
    setError(null);
    const params = new URLSearchParams({ type: "plan", filename: file.name });
    const res = await fetch(`/api/tours/${tourSlug}/upload?${params.toString()}`, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    }).catch(() => null);
    setUploading(false);

    if (!res?.ok) {
      setError("No se pudo subir el plano. Comprueba que sea una imagen válida.");
      return;
    }
    const data = (await res.json()) as { floorplanPath: string };
    onFloorplanUploaded(data.floorplanPath);
  }

  function handlePlanClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!selectedRoom || !imgRef.current) return;
    const pt = screenToImage({ x: e.clientX, y: e.clientY }, imgRef.current.getBoundingClientRect());
    if (!pt) return;
    onSetRoomPosition(selectedRoom.id, Math.round(pt.x * 10) / 10, Math.round(pt.y * 10) / 10);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[290px_1fr]">
      <aside className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Situar estancias</h2>
            <p className="text-xs text-slate-500">Elige una y haz clic en el plano</p>
          </div>
          <Button
            variant="secondary"
            className="px-3 text-xs"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            <ImagePlus className="size-4" aria-hidden />
            {uploading ? "Subiendo…" : floorplanPath ? "Cambiar" : "Subir plano"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handlePlanUpload(file);
                e.target.value = "";
              }
            }}
          />
        </div>

        {error && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        {rooms.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center text-xs text-slate-500">
            Primero sube fotos en la pestaña «Fotos».
          </p>
        ) : (
          <ul className="space-y-1.5">
            {rooms.map((room) => {
              const active = room.id === selectedRoom?.id;
              const placed = room.planX !== null && room.planY !== null;
              return (
                <li key={room.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectRoom(room.id)}
                    className={`flex min-h-11 flex-1 items-center justify-between gap-2 rounded-xl border px-3 text-left text-sm transition-colors ${
                      active
                        ? "border-brand-500 bg-brand-50/70 font-medium text-brand-800"
                        : "border-slate-100 bg-white text-slate-700 hover:border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate">{room.name}</span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        placed ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <MapPin className="size-3" aria-hidden />
                      {placed ? "Situada" : "Sin situar"}
                    </span>
                  </button>
                  {placed && (
                    <button
                      type="button"
                      title="Quitar del plano"
                      aria-label={`Quitar ${room.name} del plano`}
                      onClick={() => onSetRoomPosition(room.id, null, null)}
                      className="grid size-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <MapPinOff className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <section className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
        {!floorplanPath ? (
          <div className="grid min-h-80 place-items-center rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center">
            <div className="max-w-sm">
              <MapPin className="mx-auto size-10 text-slate-300" strokeWidth={1.5} aria-hidden />
              <h3 className="mt-3 text-base font-semibold text-slate-800">Sin plano todavía</h3>
              <p className="mt-1 text-sm text-slate-500">
                Sube una imagen del plano de la casa para activar el minimapa interactivo en el visor.
              </p>
              <Button className="mt-5" disabled={uploading} onClick={() => fileRef.current?.click()}>
                <ImagePlus className="size-4" aria-hidden />
                {uploading ? "Subiendo…" : "Subir imagen del plano"}
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <p className="mb-2 px-1 text-xs text-slate-500">
              {selectedRoom
                ? `Haz clic en el plano para situar «${selectedRoom.name}».`
                : "Selecciona una estancia para situarla."}
            </p>
            <div className="flex justify-center overflow-hidden rounded-xl bg-white p-2 shadow-inner">
              <div
                onClick={handlePlanClick}
                className="relative inline-block max-w-full cursor-crosshair select-none overflow-hidden rounded-lg"
              >
                <Image
                  ref={imgRef}
                  src={fileUrl(floorplanPath)}
                  alt="Plano de la casa"
                  width={1200}
                  height={900}
                  unoptimized
                  draggable={false}
                  className="block max-h-[65vh] h-auto w-auto max-w-full"
                />

                {rooms.map((room) => {
                  if (room.planX === null || room.planY === null) return null;
                  const active = room.id === selectedRoom?.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRoom(room.id);
                      }}
                      style={{ left: `${room.planX}%`, top: `${room.planY}%` }}
                      className="group absolute -translate-x-1/2 -translate-y-1/2 focus-visible:outline-none"
                    >
                      <span
                        className={`block size-4 rounded-full border-2 border-white shadow-md transition-transform group-hover:scale-125 ${
                          active ? "scale-125 bg-brand-600 ring-4 ring-brand-500/30" : "bg-slate-800"
                        }`}
                      />
                      <span className="mt-1 block whitespace-nowrap rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-slate-800 shadow ring-1 ring-slate-900/5">
                        {room.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
