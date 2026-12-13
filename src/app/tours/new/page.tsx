import { ArrowLeft } from "lucide-react";
import { NewTourForm } from "@/components/new/NewTourForm";
import { AppHeader } from "@/components/ui/AppHeader";
import { LinkButton } from "@/components/ui/Button";

export const metadata = { title: "Nuevo proyecto · Tour Virtual" };

export default function NewTourPage() {
  return (
    <>
      <AppHeader
        action={
          <LinkButton href="/" variant="ghost">
            <ArrowLeft className="size-4" aria-hidden /> Volver
          </LinkButton>
        }
      />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-12 pt-6">
        <h1 className="text-2xl font-semibold tracking-tight">Nuevo proyecto</h1>
        <p className="mt-1 text-sm text-slate-500">Ponle un nombre para empezar a subir las fotos de la casa.</p>
        <div className="mt-8">
          <NewTourForm />
        </div>
      </main>
    </>
  );
}
