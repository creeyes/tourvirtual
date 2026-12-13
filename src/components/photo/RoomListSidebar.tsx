"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, GripVertical, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { fileUrl } from "@/lib/fileUrl";
import type { Room } from "@/lib/types";

interface RoomListSidebarProps {
  rooms: Room[];
  selectedRoomId: string | null;
  uploadingText: string | null;
  onSelect: (roomId: string) => void;
  onUploadFiles: (files: FileList) => void;
  onRename: (roomId: string, name: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onRequestDelete: (room: Room) => void;
}

export function RoomListSidebar({
  rooms,
  selectedRoomId,
  uploadingText,
  onSelect,
  onUploadFiles,
  onRename,
  onReorder,
  onRequestDelete,
}: RoomListSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  return (
    <aside className="flex flex-col rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Estancias ({rooms.length})</h2>
          <p className="text-xs text-slate-500">Arrastra para reordenar</p>
        </div>
        <Button
          variant="primary"
          className="px-3 text-xs"
          disabled={Boolean(uploadingText)}
          onClick={() => fileInputRef.current?.click()}
        >
          <ImagePlus className="size-4" aria-hidden />
          {uploadingText ? "Subiendo…" : "Subir fotos"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onUploadFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
      </div>

      {uploadingText && (
        <p className="mb-3 rounded-xl bg-brand-50 px-3 py-2 text-xs font-medium text-brand-700">{uploadingText}</p>
      )}

      {rooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
          <p className="text-sm font-medium text-slate-700">Sube las fotos de la casa</p>
          <p className="mt-1 text-xs text-slate-500">Puedes seleccionar varias a la vez. Cada foto crea una estancia.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rooms.map((room, index) => {
            const active = room.id === selectedRoomId;
            const isOver = overIndex === index && dragIndex !== null && dragIndex !== index;
            return (
              <li
                key={room.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOverIndex(index);
                }}
                onDragLeave={() => setOverIndex(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIndex !== null && dragIndex !== index) {
                    onReorder(dragIndex, index);
                  }
                  setDragIndex(null);
                  setOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setOverIndex(null);
                }}
                onClick={() => onSelect(room.id)}
                className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2 transition-colors ${
                  active
                    ? "border-brand-500 bg-brand-50/60"
                    : "border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50/70"
                } ${isOver ? "ring-2 ring-brand-400" : ""}`}
              >
                <GripVertical className="hidden size-4 shrink-0 cursor-grab text-slate-300 sm:block" aria-hidden />

                <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {room.thumbPath || room.photoPath ? (
                    <Image
                      src={fileUrl(room.thumbPath ?? room.photoPath ?? "")}
                      alt=""
                      fill
                      unoptimized
                      sizes="64px"
                      className="object-cover"
                    />
                  ) : null}
                </div>

                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={room.name}
                    maxLength={80}
                    aria-label={`Nombre de la estancia ${index + 1}`}
                    onClick={(e) => e.stopPropagation()}
                    onFocus={() => onSelect(room.id)}
                    onChange={(e) => onRename(room.id, e.target.value)}
                    className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium text-slate-900 hover:border-slate-200 focus:border-brand-500 focus:bg-white focus:outline-none"
                  />
                  <p className="px-1.5 text-[11px] text-slate-500">
                    {room.linksFrom.length} {room.linksFrom.length === 1 ? "flecha" : "flechas"}
                  </p>
                </div>

                <div className="flex flex-col sm:hidden">
                  <button
                    type="button"
                    disabled={index === 0}
                    aria-label="Subir estancia"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReorder(index, index - 1);
                    }}
                    className="grid size-6 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ChevronUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === rooms.length - 1}
                    aria-label="Bajar estancia"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReorder(index, index + 1);
                    }}
                    className="grid size-6 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ChevronDown className="size-4" />
                  </button>
                </div>

                <button
                  type="button"
                  aria-label={`Borrar ${room.name}`}
                  title="Borrar estancia"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestDelete(room);
                  }}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
