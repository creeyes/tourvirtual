"use client";

import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import type { AutopilotStatus } from "@/features/autopilot";

interface AutopilotBarProps {
  status: AutopilotStatus;
  muted: boolean;
  roomName: string;
  autopilotNote: string | null;
  onToggleAutopilot: () => void;
  onToggleMute: () => void;
}

/**
 * Controles compartidos de Autopilot (Play/Pausa) y silencio global,
 * más la tarjeta discreta con el nombre de la estancia y la nota del Autopilot.
 */
export function AutopilotBar({
  status,
  muted,
  roomName,
  autopilotNote,
  onToggleAutopilot,
  onToggleMute,
}: AutopilotBarProps) {
  const running = status === "running";

  return (
    <>
      <div data-autopilot-control className="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleAutopilot}
          aria-label={running ? "Pausar tour automático" : "Iniciar tour automático"}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold shadow-md ring-1 backdrop-blur transition-colors ${
            running
              ? "bg-brand-600 text-white ring-brand-700/20 hover:bg-brand-700"
              : "bg-white/90 text-slate-800 ring-slate-900/5 hover:bg-white"
          }`}
        >
          {running ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          <span className="hidden sm:inline">{running ? "Pausar" : "Tour auto"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? "Activar voz" : "Silenciar voz"}
          title={muted ? "Activar voz" : "Silenciar voz"}
          className={`grid size-11 place-items-center rounded-full shadow-md ring-1 backdrop-blur transition-colors ${
            muted
              ? "bg-slate-900/80 text-white ring-white/10 hover:bg-slate-900"
              : "bg-white/90 text-slate-800 ring-slate-900/5 hover:bg-white"
          }`}
        >
          {muted ? <VolumeX className="size-4.5" aria-hidden /> : <Volume2 className="size-4.5" aria-hidden />}
        </button>
      </div>

      {running && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-3 top-28 z-20 flex justify-center sm:inset-x-auto sm:left-1/2 sm:top-16 sm:-translate-x-1/2"
        >
          <div className="max-w-md rounded-2xl bg-white/92 px-4 py-2.5 text-center shadow-lg ring-1 ring-slate-900/5 backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">{roomName}</p>
            {autopilotNote && <p className="mt-0.5 text-sm text-slate-700">{autopilotNote}</p>}
          </div>
        </div>
      )}
    </>
  );
}
