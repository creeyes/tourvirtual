"use client";

import Image from "next/image";
import { useState } from "react";
import { ChevronDown, ChevronUp, Images } from "lucide-react";
import { fileUrl } from "@/lib/fileUrl";
import type { Room } from "@/lib/types";

interface RoomStripProps {
  rooms: Room[];
  currentRoomId: string;
  onSelect: (room: Room) => void;
}

/** Tira de miniaturas inferior, discreta y colapsable para saltar rápido entre estancias. */
export function RoomStrip({ rooms, currentRoomId, onSelect }: RoomStripProps) {
  const [open, setOpen] = useState(true);

  if (rooms.length <= 1) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="pointer-events-auto mb-1.5 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-slate-700 shadow-md ring-1 ring-slate-900/5 backdrop-blur hover:bg-white"
      >
        <Images className="size-3.5 text-brand-600" aria-hidden />
        <span>Estancias ({rooms.length})</span>
        {open ? <ChevronDown className="size-3.5" aria-hidden /> : <ChevronUp className="size-3.5" aria-hidden />}
      </button>

      {open && (
        <nav
          aria-label="Estancias del tour"
          className="pointer-events-auto flex max-w-full gap-2 overflow-x-auto rounded-2xl bg-white/90 p-2 shadow-lg ring-1 ring-slate-900/5 backdrop-blur"
        >
          {rooms.map((room) => {
            const active = room.id === currentRoomId;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => onSelect(room)}
                aria-current={active ? "page" : undefined}
                className={`group relative flex w-24 shrink-0 flex-col overflow-hidden rounded-xl border-2 text-left transition-all ${
                  active ? "border-brand-600 shadow-sm" : "border-transparent opacity-85 hover:opacity-100"
                }`}
              >
                <div className="relative h-14 w-full bg-slate-100">
                  {room.thumbPath || room.photoPath ? (
                    <Image
                      src={fileUrl(room.thumbPath ?? room.photoPath ?? "")}
                      alt=""
                      fill
                      unoptimized
                      sizes="96px"
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <span
                  className={`truncate px-1.5 py-1 text-[11px] font-medium ${
                    active ? "bg-brand-50 text-brand-700" : "bg-white text-slate-700"
                  }`}
                >
                  {room.name}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
