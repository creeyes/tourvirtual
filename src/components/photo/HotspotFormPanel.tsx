"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { fileUrl } from "@/lib/fileUrl";
import type { InfoHotspot } from "@/lib/types";

interface HotspotFormPanelProps {
  tourSlug: string;
  hotspot: InfoHotspot;
  onChange: (patch: Partial<Pick<InfoHotspot, "title" | "body" | "imagePath">>) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** Panel de edición del punto de información seleccionado. */
export function HotspotFormPanel({ tourSlug, hotspot, onChange, onDelete, onClose }: HotspotFormPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleImageUpload(file: File) {
    setUploading(true);
    setUploadError(null);
    const params = new URLSearchParams({ type: "hotspot", filename: file.name });
    const res = await fetch(`/api/tours/${tourSlug}/upload?${params.toString()}`, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    }).catch(() => null);
    setUploading(false);

    if (!res?.ok) {
      setUploadError("No se pudo subir la imagen.");
      return;
    }
    const data = (await res.json()) as { imagePath: string };
    onChange({ imagePath: data.imagePath });
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Punto de información</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar propiedades"
          className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-3">
          <div>
            <label htmlFor="hotspot-title" className="block text-xs font-medium text-slate-600">
              Título
            </label>
            <input
              id="hotspot-title"
              type="text"
              value={hotspot.title}
              maxLength={100}
              placeholder="Ej.: Encimera de mármol"
              onChange={(e) => onChange({ title: e.target.value })}
              className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="hotspot-body" className="block text-xs font-medium text-slate-600">
              Descripción (opcional)
            </label>
            <textarea
              id="hotspot-body"
              rows={3}
              value={hotspot.body ?? ""}
              maxLength={1500}
              placeholder="Detalles, materiales, medidas o extras…"
              onChange={(e) => onChange({ body: e.target.value || null })}
              className="mt-1 block w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600">Imagen opcional</span>
          <div className="mt-1">
            {hotspot.imagePath ? (
              <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <div className="relative aspect-[16/10] w-full">
                  <Image
                    src={fileUrl(hotspot.imagePath)}
                    alt=""
                    fill
                    unoptimized
                    sizes="320px"
                    className="object-cover"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 p-2">
                  <Button
                    variant="secondary"
                    className="min-h-9 px-3 text-xs"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploading ? "Subiendo…" : "Cambiar"}
                  </Button>
                  <Button
                    variant="ghost"
                    className="min-h-9 px-2.5 text-xs text-red-600 hover:bg-red-50"
                    onClick={() => onChange({ imagePath: null })}
                  >
                    Quitar
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="flex min-h-28 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50/30 hover:text-brand-700"
              >
                <ImagePlus className="size-5" aria-hidden />
                <span>{uploading ? "Subiendo imagen…" : "Añadir imagen de detalle"}</span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  handleImageUpload(file);
                  e.target.value = "";
                }
              }}
            />
            {uploadError && <p className="mt-1.5 text-xs text-red-600">{uploadError}</p>}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <p className="text-xs text-slate-400">
          Posición: {(hotspot.x ?? 0).toFixed(1)}%, {(hotspot.y ?? 0).toFixed(1)}% · Arrastra el icono para moverlo
        </p>
        <Button variant="ghost" onClick={onDelete} className="text-red-600 hover:bg-red-50 hover:text-red-700">
          <Trash2 className="size-4" aria-hidden /> Borrar punto
        </Button>
      </div>
    </div>
  );
}
