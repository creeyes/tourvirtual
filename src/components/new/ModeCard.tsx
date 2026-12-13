import { Camera, Check, ScanLine, type LucideIcon } from "lucide-react";
import type { TourMode } from "@/lib/types";

interface ModeInfo {
  icon: LucideIcon;
  title: string;
  badge: string;
  description: string;
  needs: string;
}

export const MODE_INFO: Record<TourMode, ModeInfo> = {
  PHOTOS: {
    icon: Camera,
    title: "Tengo fotos",
    badge: "📷 FOTOS · 2.5D",
    description: "Fotos normales del móvil (no 360º) unidas con flechas y un efecto de «caminar» entre estancias.",
    needs: "Necesitas: fotos en horizontal, a la altura de los ojos y con las luces encendidas.",
  },
  SPLAT: {
    icon: ScanLine,
    title: "Tengo un vídeo o escaneo 3D",
    badge: "🎥 VÍDEO · 3D",
    description: "Un escaneo de la casa convertido en 3D (Gaussian Splatting) para caminar libremente por ella.",
    needs: "Necesitas: un archivo .spz o .ply (p. ej. de Scaniverse, limpiado en SuperSplat).",
  },
};

interface ModeCardProps {
  mode: TourMode;
  selected: boolean;
  onSelect: (mode: TourMode) => void;
}

/** Tarjeta grande seleccionable (role=radio dentro de un radiogroup). */
export function ModeCard({ mode, selected, onSelect }: ModeCardProps) {
  const info = MODE_INFO[mode];
  const Icon = info.icon;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onSelect(mode)}
      className={`relative flex w-full flex-col items-start gap-3 rounded-2xl border-2 p-5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
        selected
          ? "border-brand-500 bg-brand-50/60 shadow-sm"
          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
      }`}
    >
      <span
        className={`grid size-12 place-items-center rounded-xl ${selected ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600"}`}
      >
        <Icon className="size-6" aria-hidden />
      </span>
      <span
        className={`absolute right-4 top-4 grid size-6 place-items-center rounded-full border-2 ${
          selected ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300"
        }`}
        aria-hidden
      >
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </span>
      <span>
        <span className="block text-lg font-semibold text-slate-900">{info.title}</span>
        <span className="mt-0.5 block text-xs font-medium tracking-wide text-slate-500">{info.badge}</span>
      </span>
      <span className="text-sm leading-relaxed text-slate-600">{info.description}</span>
      <span className="text-xs leading-relaxed text-slate-500">{info.needs}</span>
    </button>
  );
}
