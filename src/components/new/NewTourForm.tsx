"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, Camera } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createTourSchema } from "@/lib/schemas";
import { slugify } from "@/lib/slug";
import type { TourSummary } from "@/lib/types";

export function NewTourForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = createTourSchema.safeParse({ title, mode: "PHOTOS" });
  const canSubmit = parsed.success && !busy;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed.success) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/tours", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    }).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      setError("No se pudo crear el proyecto. Revisa el título e inténtalo de nuevo.");
      return;
    }
    const tour = (await res.json()) as TourSummary;
    router.push(`/editor/${tour.slug}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label htmlFor="title" className="block text-sm font-medium text-slate-700">
          Título del proyecto
        </label>
        <input
          id="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Ej.: Piso en la calle Mayor"
          autoComplete="off"
          autoFocus
          className="mt-2 block min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
        />
        <p className="mt-1.5 text-xs text-slate-500">
          Dirección: /{title.trim() ? slugify(title) : "…"}
          <span className="text-slate-400"> (si ya existe, se añade un número)</span>
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Camera className="size-5" aria-hidden />
        </span>
        <div className="text-xs leading-relaxed text-slate-600">
          <p className="font-semibold text-slate-800">Consejo para tus fotos</p>
          <p className="mt-0.5">
            Haz las fotos en horizontal, a la altura de los ojos (~1,6 m), con todas las luces encendidas y las puertas
            abiertas. En el siguiente paso podrás subirlas, conectar las estancias con flechas, añadir plano y voz.
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <Button type="submit" disabled={!canSubmit} className="w-full sm:w-auto sm:px-6">
        {busy ? "Creando…" : "Crear proyecto"} <ArrowRight className="size-4" aria-hidden />
      </Button>
    </form>
  );
}
