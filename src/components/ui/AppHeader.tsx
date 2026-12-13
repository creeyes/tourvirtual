import Link from "next/link";
import { House } from "lucide-react";
import type { ReactNode } from "react";

/** Cabecera común, ligera y pegada arriba. */
export function AppHeader({ action }: { action?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-100 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-semibold tracking-tight text-slate-900">
          <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600">
            <House className="size-4.5" aria-hidden />
          </span>
          Tour Virtual
        </Link>
        {action}
      </div>
    </header>
  );
}
