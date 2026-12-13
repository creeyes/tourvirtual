"use client";

import Image from "next/image";
import { useEffect } from "react";
import { X } from "lucide-react";
import { fileUrl } from "@/lib/fileUrl";
import type { InfoHotspot } from "@/lib/types";

interface InfoCardProps {
  hotspot: InfoHotspot | null;
  onClose: () => void;
}

/**
 * Tarjeta de punto de información compartida por FOTOS y 3D:
 * bottom-sheet en móvil (< 640px) y panel lateral derecho en PC (>= 640px).
 */
export function InfoCard({ hotspot, onClose }: InfoCardProps) {
  useEffect(() => {
    if (!hotspot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hotspot, onClose]);

  if (!hotspot) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-slate-950/35 backdrop-blur-[2px] sm:items-center sm:justify-end sm:bg-transparent sm:backdrop-blur-none sm:pointer-events-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-card-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pointer-events-auto flex max-h-[78dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl ring-1 ring-slate-900/10 sm:mr-4 sm:max-h-[80dvh] sm:w-96 sm:rounded-2xl"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden />

        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
          <h2 id="info-card-title" className="text-lg font-semibold leading-snug text-slate-900">
            {hotspot.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar información"
            className="grid size-10 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="overflow-y-auto px-5 pb-6">
          {hotspot.imagePath && (
            <div className="relative mb-4 aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-100">
              <Image
                src={fileUrl(hotspot.imagePath)}
                alt={hotspot.title}
                fill
                unoptimized
                sizes="(min-width: 640px) 360px, 100vw"
                className="object-cover"
              />
            </div>
          )}

          {hotspot.body ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">{hotspot.body}</p>
          ) : (
            <p className="text-sm text-slate-400">Sin descripción adicional.</p>
          )}
        </div>
      </div>
    </div>
  );
}
