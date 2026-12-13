import { MODE_LABEL, type TourMode } from "@/lib/types";

const STYLE: Record<TourMode, string> = {
  PHOTOS: "bg-amber-50 text-amber-800 ring-amber-200",
  SPLAT: "bg-violet-50 text-violet-800 ring-violet-200",
};

export function ModeBadge({ mode, className = "" }: { mode: TourMode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STYLE[mode]} ${className}`}
    >
      {MODE_LABEL[mode]}
    </span>
  );
}
