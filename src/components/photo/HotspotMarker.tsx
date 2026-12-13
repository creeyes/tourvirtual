import { Info } from "lucide-react";

interface HotspotMarkerProps {
  title: string;
  selected?: boolean;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  className?: string;
}

/** Icono «i» limpio y táctil (>= 44 px) para puntos de información, compartido por editor y visor. */
export function HotspotMarker({ title, selected = false, onClick, onPointerDown, className = "" }: HotspotMarkerProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={onPointerDown}
      title={title}
      aria-label={`Información: ${title}`}
      className={`group relative grid size-11 place-items-center focus-visible:outline-none ${className}`}
    >
      <span
        className={`grid size-9 place-items-center rounded-full border-2 shadow-lg backdrop-blur transition-transform duration-150 group-hover:scale-110 group-active:scale-95 ${
          selected
            ? "border-brand-600 bg-brand-600 text-white ring-4 ring-brand-500/30"
            : "border-white bg-brand-600/95 text-white hover:bg-brand-600"
        }`}
      >
        <Info className="size-4.5" strokeWidth={2.4} aria-hidden />
      </span>
    </button>
  );
}
