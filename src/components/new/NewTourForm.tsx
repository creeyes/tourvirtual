"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, Box, Camera } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createTourSchema } from "@/lib/schemas";
import { slugify } from "@/lib/slug";
import type { TourMode, TourSummary } from "@/lib/types";

const MODES: { value: TourMode; title: string; detail: string; Icon: typeof Camera }[] = [
  {
    value: "SPLAT",
    title: "Tour 3D",
    detail: "Graba un vídeo (o muchas fotos) y camina libremente por dentro de la casa.",
    Icon: Box,
  },
  {
    value: "PHOTOS",
    title: "Tour de fotos",
    detail: "Una foto por estancia unidas con flechas. Rápido y ligero.",
    Icon: Camera,
  },
];

export function NewTourForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<TourMode>("SPLAT");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = createTourSchema.safeParse({ title, mode });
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

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Tipo de tour</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {MODES.map(({ value, title: modeTitle, detail, Icon }) => (
            <label
              key={value}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                mode === value ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100" : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="mode"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
                className="sr-only"
              />
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-100">
                <Icon className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900">{modeTitle}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{detail}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">El tipo no se puede cambiar después.</p>
      </fieldset>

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
