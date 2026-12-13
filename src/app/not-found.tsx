import { SearchX } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <SearchX className="size-10 text-slate-300" strokeWidth={1.5} aria-hidden />
      <h1 className="mt-4 text-xl font-semibold">No encontrado</h1>
      <p className="mt-1 text-sm text-slate-500">Este proyecto no existe o se ha eliminado.</p>
      <LinkButton href="/" className="mt-6">
        Ir a mis proyectos
      </LinkButton>
    </main>
  );
}
