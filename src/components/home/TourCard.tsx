"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, House, Pencil, Trash2 } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { fileUrl } from "@/lib/fileUrl";
import type { TourSummary } from "@/lib/types";
import Link from "next/link";

function Cover({ tour }: { tour: TourSummary }) {
  if (tour.coverPath) {
    return (
      <Image
        src={fileUrl(tour.coverPath)}
        alt=""
        fill
        unoptimized
        sizes="(min-width: 640px) 50vw, 100vw"
        className="object-cover"
      />
    );
  }
  return (
    <div className="grid size-full place-items-center bg-gradient-to-br from-brand-50 via-white to-sky-50">
      <House className="size-10 text-brand-500/60" strokeWidth={1.5} aria-hidden />
    </div>
  );
}

export function TourCard({ tour }: { tour: TourSummary }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/tours/${tour.slug}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res || (!res.ok && res.status !== 404)) {
      setError("No se pudo eliminar. Inténtalo de nuevo.");
      return;
    }
    setConfirming(false);
    router.refresh();
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-shadow hover:shadow-md">
      <Link href={`/editor/${tour.slug}`} className="relative block aspect-[16/10] bg-slate-50" aria-label={`Editar ${tour.title}`}>
        <Cover tour={tour} />
        {tour.mode === "SPLAT" && (
          <span className="absolute top-3 left-3 rounded-full bg-slate-900/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
            3D
          </span>
        )}
      </Link>
      <div className="p-4">
        <h2 className="truncate text-base font-semibold text-slate-900" title={tour.title}>
          {tour.title}
        </h2>
        <p className="mt-0.5 truncate text-xs text-slate-500">/{tour.slug}</p>
        <div className="mt-4 flex items-center gap-2">
          <Link href={`/editor/${tour.slug}`} className={buttonClass("secondary", "flex-1")}>
            <Pencil className="size-4" aria-hidden /> Editor
          </Link>
          <Link href={`/tour/${tour.slug}`} className={buttonClass("secondary", "flex-1")}>
            <Eye className="size-4" aria-hidden /> Visor
          </Link>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className={buttonClass("ghost", "w-11 px-0 text-slate-400 hover:bg-red-50 hover:text-red-600")}
            aria-label={`Eliminar ${tour.title}`}
            title="Eliminar"
          >
            <Trash2 className="size-4.5" aria-hidden />
          </button>
        </div>
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>
      <ConfirmDialog
        open={confirming}
        title="¿Eliminar este proyecto?"
        description={`Se borrará «${tour.title}» con todas sus estancias, puntos y archivos. No se puede deshacer.`}
        confirmLabel="Eliminar"
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setConfirming(false)}
      />
    </article>
  );
}
