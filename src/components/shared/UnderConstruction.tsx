import { notFound } from "next/navigation";
import { ArrowLeft, Construction, Eye, Pencil } from "lucide-react";
import { AppHeader } from "@/components/ui/AppHeader";
import { LinkButton } from "@/components/ui/Button";
import { ModeBadge } from "@/components/ui/ModeBadge";
import { slugParamSchema } from "@/lib/schemas";
import { getTourSummary } from "@/lib/tours";

interface UnderConstructionProps {
  params: Promise<{ slug: string }>;
  view: "editor" | "visor";
}

/** Pantalla provisional de editor y visor (Fase 1): título, modo y «En construcción». */
export async function UnderConstruction({ params, view }: UnderConstructionProps) {
  const { slug } = await params;
  if (!slugParamSchema.safeParse(slug).success) notFound();
  const tour = await getTourSummary(slug);
  if (!tour) notFound();

  const other =
    view === "editor"
      ? { href: `/tour/${tour.slug}`, label: "Abrir visor", Icon: Eye }
      : { href: `/editor/${tour.slug}`, label: "Abrir editor", Icon: Pencil };

  return (
    <>
      <AppHeader
        action={
          <LinkButton href="/" variant="ghost">
            <ArrowLeft className="size-4" aria-hidden /> Proyectos
          </LinkButton>
        }
      />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-4 pb-12 pt-12 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          {view === "editor" ? "Editor" : "Visor"}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight break-words">{tour.title}</h1>
        <ModeBadge mode={tour.mode} className="mt-3" />
        <div className="mt-10 w-full rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10">
          <Construction className="mx-auto size-10 text-amber-500" strokeWidth={1.5} aria-hidden />
          <p className="mt-3 font-medium text-slate-700">En construcción</p>
          <p className="mt-1 text-sm text-slate-500">Esta parte llegará en las próximas fases.</p>
        </div>
        <LinkButton href={other.href} variant="secondary" className="mt-6">
          <other.Icon className="size-4" aria-hidden /> {other.label}
        </LinkButton>
      </main>
    </>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto mt-24 h-6 w-48 animate-pulse rounded bg-slate-100" aria-label="Cargando" />
  );
}
