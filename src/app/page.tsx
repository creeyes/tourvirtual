import { Suspense } from "react";
import { Plus } from "lucide-react";
import { TourList, TourListSkeleton } from "@/components/home/TourList";
import { AppHeader } from "@/components/ui/AppHeader";
import { LinkButton } from "@/components/ui/Button";

export default function HomePage() {
  return (
    <>
      <AppHeader
        action={
          <LinkButton href="/tours/new">
            <Plus className="size-4" aria-hidden /> <span>Nuevo</span>
          </LinkButton>
        }
      />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-12 pt-6">
        <h1 className="text-2xl font-semibold tracking-tight">Mis proyectos</h1>
        <p className="mt-1 text-sm text-slate-500">Tours virtuales para recorrer la casa en PC y en el móvil.</p>
        <div className="mt-6">
          <Suspense fallback={<TourListSkeleton />}>
            <TourList />
          </Suspense>
        </div>
      </main>
    </>
  );
}
