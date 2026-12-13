import { MapPin } from "lucide-react";

interface RoomLabelProps {
  name: string;
  className?: string;
}

/** Rótulo discreto con el nombre de la estancia actual (compartido entre FOTOS y 3D). */
export function RoomLabel({ name, className = "" }: RoomLabelProps) {
  return (
    <div
      className={`inline-flex max-w-[70vw] items-center gap-2 rounded-full bg-white/90 px-3.5 py-2 text-sm font-semibold text-slate-900 shadow-md ring-1 ring-slate-900/5 backdrop-blur ${className}`}
    >
      <MapPin className="size-4 shrink-0 text-brand-600" aria-hidden />
      <span className="truncate">{name}</span>
    </div>
  );
}
