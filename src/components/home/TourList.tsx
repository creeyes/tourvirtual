import { connection } from "next/server";
import { Plus, Sparkles } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { listTours } from "@/lib/tours";
import { TourCard } from "./TourCard";

/** Lista de proyectos (servidor). Se renderiza en cada petición. */
export async function TourList() {
  await connection();
  const tours = await listTours();

  if (tours.length === 0) {
    return (
      <div className="mx-auto mt-6 max-w-md rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-brand-50 text-brand-600">
          <Sparkles className="size-6" aria-hidden />
        </span>
        <h2 className="mt-4 text-lg font-semibold">Aún no hay proyectos</h2>
        <p className="mt-1 text-sm text-slate-500">Crea tu primer tour con fotos o con un escaneo 3D.</p>
        <LinkButton href="/tours/new" className="mt-6">
          <Plus className="size-4" aria-hidden /> Nuevo proyecto
        </LinkButton>
      </div>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tours.map((tour) => (
        <li key={tour.id}>
          <TourCard tour={tour} />
        </li>
      ))}
    </ul>
  );
}

export function TourListSkeleton() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="overflow-hidden rounded-2xl border border-slate-100">
          <div className="aspect-[16/10] animate-pulse bg-slate-100" />
          <div className="space-y-2 p-4">
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-11 animate-pulse rounded-xl bg-slate-50" />
          </div>
        </li>
      ))}
    </ul>
  );
}
