"use client";

import { CheckCircle2 } from "lucide-react";

interface ToastProps {
  message: string | null;
}

/** Aviso discreto flotante abajo al centro (desaparece solo desde el padre). */
export function Toast({ message }: ToastProps) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4"
    >
      <div className="inline-flex items-center gap-2 rounded-full bg-slate-900/90 px-4 py-2.5 text-sm font-medium text-white shadow-lg backdrop-blur">
        <CheckCircle2 className="size-4 text-emerald-400" aria-hidden />
        <span>{message}</span>
      </div>
    </div>
  );
}
