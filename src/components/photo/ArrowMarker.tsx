import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronsDown,
  ChevronsUp,
  type LucideIcon,
} from "lucide-react";
import type { Arrow } from "@/lib/types";

export const ARROW_META: Record<Arrow, { label: string; Icon: LucideIcon }> = {
  STRAIGHT: { label: "Recto", Icon: ArrowUp },
  LEFT: { label: "Izquierda", Icon: ArrowLeft },
  RIGHT: { label: "Derecha", Icon: ArrowRight },
  UP: { label: "Subir", Icon: ChevronsUp },
  DOWN: { label: "Bajar", Icon: ChevronsDown },
};

interface ArrowMarkerProps {
  arrow: Arrow;
  label?: string | null;
  selected?: boolean;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  className?: string;
  title?: string;
}

/** Flecha de paso elegante, táctil (>= 44 px) y compartida entre editor y visor. */
export function ArrowMarker({
  arrow,
  label,
  selected = false,
  onClick,
  onPointerDown,
  className = "",
  title,
}: ArrowMarkerProps) {
  const { Icon } = ARROW_META[arrow];

  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={onPointerDown}
      title={title ?? label ?? undefined}
      className={`group flex flex-col items-center gap-1 focus-visible:outline-none ${className}`}
    >
      <span
        className={`grid size-11 place-items-center rounded-full border-2 shadow-lg backdrop-blur transition-transform duration-150 group-hover:scale-110 group-active:scale-95 ${
          selected
            ? "border-brand-600 bg-brand-600 text-white ring-4 ring-brand-500/30"
            : "border-white/95 bg-white/90 text-slate-900 hover:bg-white"
        }`}
      >
        <Icon className="size-5" strokeWidth={2.4} aria-hidden />
      </span>
      {label && (
        <span className="max-w-36 truncate rounded-full bg-slate-900/75 px-2.5 py-0.5 text-xs font-medium text-white shadow backdrop-blur-sm">
          {label}
        </span>
      )}
    </button>
  );
}
