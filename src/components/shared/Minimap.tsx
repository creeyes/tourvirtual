"use client";

import Image from "next/image";
import { useState } from "react";
import { Map as MapIcon, X } from "lucide-react";
import { fileUrl } from "@/lib/fileUrl";

export interface MinimapRoom {
  id: string;
  name: string;
  x: number;
  y: number;
}

interface MinimapProps {
  floorplanPath: string | null;
  rooms: MinimapRoom[];
  currentRoomId?: string | null;
  onSelectRoom?: (roomId: string) => void;
}

/**
 * Minimapa colapsable ubicado arriba a la derecha para no solaparse nunca con la tira inferior.
 * Plegado por defecto en móvil (< 640px) y desplegado en PC.
 */
export function Minimap({ floorplanPath, rooms, currentRoomId, onSelectRoom }: MinimapProps) {
  const [openDesktop, setOpenDesktop] = useState(true);
  const [openMobile, setOpenMobile] = useState(false);

  if (!floorplanPath) return null;

  function renderPlanContent() {
    if (!floorplanPath) return null;
    return (
      <div className="relative overflow-hidden rounded-xl bg-white">
        <Image
          src={fileUrl(floorplanPath)}
          alt="Plano de la casa"
          width={600}
          height={450}
          unoptimized
          draggable={false}
          className="block h-auto w-full"
        />

        {rooms.map((room) => {
          const active = room.id === currentRoomId;
          return (
            <button
              key={room.id}
              type="button"
              title={room.name}
              aria-label={`Ir a ${room.name}`}
              aria-current={active ? "location" : undefined}
              onClick={() => {
                setOpenMobile(false);
                onSelectRoom?.(room.id);
              }}
              style={{ left: `${room.x}%`, top: `${room.y}%` }}
              className="group absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center focus-visible:outline-none"
            >
              {active && <span className="absolute size-6 animate-ping rounded-full bg-brand-500/50" aria-hidden />}
              <span
                className={`relative block rounded-full border-2 border-white shadow transition-transform group-hover:scale-125 ${
                  active ? "size-3.5 bg-brand-600" : "size-3 bg-slate-700 hover:bg-brand-500"
                }`}
              />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed right-3 top-16 z-20 flex flex-col items-end">
      {/* Móvil (< 640px): plegado por defecto */}
      <div className="sm:hidden">
        {!openMobile ? (
          <button
            type="button"
            onClick={() => setOpenMobile(true)}
            aria-label="Abrir plano"
            className="pointer-events-auto inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/90 px-3.5 text-xs font-semibold text-slate-800 shadow-md ring-1 ring-slate-900/5 backdrop-blur hover:bg-white"
          >
            <MapIcon className="size-4 text-brand-600" aria-hidden />
            Plano
          </button>
        ) : (
          <div className="pointer-events-auto w-60 rounded-2xl bg-white/95 p-2 shadow-xl ring-1 ring-slate-900/10 backdrop-blur">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-slate-700">Plano</span>
              <button
                type="button"
                onClick={() => setOpenMobile(false)}
                aria-label="Cerrar plano"
                className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>
            {renderPlanContent()}
          </div>
        )}
      </div>

      {/* PC (>= 640px): desplegado por defecto, colapsable */}
      <div className="hidden sm:block">
        {!openDesktop ? (
          <button
            type="button"
            onClick={() => setOpenDesktop(true)}
            aria-label="Abrir plano"
            className="pointer-events-auto inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/90 px-3.5 text-xs font-semibold text-slate-800 shadow-md ring-1 ring-slate-900/5 backdrop-blur hover:bg-white"
          >
            <MapIcon className="size-4 text-brand-600" aria-hidden />
            Plano
          </button>
        ) : (
          <div className="pointer-events-auto w-64 rounded-2xl bg-white/95 p-2 shadow-xl ring-1 ring-slate-900/10 backdrop-blur">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-slate-700">Plano</span>
              <button
                type="button"
                onClick={() => setOpenDesktop(false)}
                aria-label="Ocultar plano"
                className="grid size-7 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>
            {renderPlanContent()}
          </div>
        )}
      </div>
    </div>
  );
}
