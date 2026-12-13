"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Play, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Narrator } from "@/features/narrator";
import type { Room } from "@/lib/types";

interface TtsStatus {
  available: boolean;
  provider: "openai" | "elevenlabs" | null;
}

interface RoomNarrationPanelProps {
  room: Room;
  autopilotSeconds: number;
  ttsStatus: TtsStatus;
  onChangeRoom: (patch: Partial<Pick<Room, "narrationText" | "autopilotNote" | "narrationAudioPath">>) => void;
  onChangeAutopilotSeconds: (seconds: number) => void;
}

/** Panel de narración por voz (Web Speech + MP3 IA) y nota de Autopilot por estancia. */
export function RoomNarrationPanel({
  room,
  autopilotSeconds,
  ttsStatus,
  onChangeRoom,
  onChangeAutopilotSeconds,
}: RoomNarrationPanelProps) {
  const narratorRef = useRef<Narrator | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const narrator = new Narrator(false);
    narratorRef.current = narrator;
    return () => {
      narrator.dispose();
      narratorRef.current = null;
    };
  }, []);

  const hasText = Boolean(room.narrationText?.trim());

  async function handleGenerateVoice() {
    if (!hasText || !ttsStatus.available) return;
    setGenerating(true);
    setError(null);
    const res = await fetch(`/api/rooms/${room.id}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: room.narrationText?.trim() }),
    }).catch(() => null);
    setGenerating(false);

    if (!res?.ok) {
      const payload = (await res?.json().catch(() => null)) as { error?: string } | null;
      setError(payload?.error ?? "No se pudo generar el audio.");
      return;
    }

    const data = (await res.json()) as { narrationAudioPath: string };
    onChangeRoom({ narrationAudioPath: data.narrationAudioPath });
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Volume2 className="size-4 text-brand-600" aria-hidden />
          <h3 className="text-sm font-semibold text-slate-900">Voz y Autopilot · {room.name}</h3>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <span>Segundos por estancia:</span>
          <input
            type="number"
            min={1}
            max={60}
            value={autopilotSeconds}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n)) onChangeAutopilotSeconds(Math.min(60, Math.max(1, Math.round(n))));
            }}
            className="h-9 w-16 rounded-lg border border-slate-200 px-2 text-center text-sm font-medium text-slate-900 focus:border-brand-500 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="room-narration" className="block text-xs font-medium text-slate-600">
            Texto de narración (se lee al entrar en esta estancia)
          </label>
          <textarea
            id="room-narration"
            rows={3}
            value={room.narrationText ?? ""}
            maxLength={2000}
            placeholder="Ej.: Bienvenido al salón principal, muy luminoso con orientación sur y salida directa al jardín."
            onChange={(e) => onChangeRoom({ narrationText: e.target.value || null })}
            className="mt-1 block w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-col justify-between gap-3">
          <div>
            <label htmlFor="room-autopilot-note" className="block text-xs font-medium text-slate-600">
              Nota de tarjeta en Autopilot (breve)
            </label>
            <input
              id="room-autopilot-note"
              type="text"
              value={room.autopilotNote ?? ""}
              maxLength={300}
              placeholder="Ej.: 28 m² · Tarima de roble y luz natural"
              onChange={(e) => onChangeRoom({ autopilotNote: e.target.value || null })}
              className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              disabled={!hasText}
              onClick={() => narratorRef.current?.previewWebSpeech(room.narrationText ?? "")}
              className="px-3 text-xs"
            >
              <Play className="size-3.5" aria-hidden /> Escuchar
            </Button>

            <Button
              variant="primary"
              disabled={!ttsStatus.available || !hasText || generating}
              onClick={handleGenerateVoice}
              className="px-3 text-xs"
              title={
                ttsStatus.available
                  ? `Generar MP3 con ${ttsStatus.provider}`
                  : "Configura OPENAI_API_KEY o ELEVENLABS_API_KEY en .env.local"
              }
            >
              <Sparkles className="size-3.5" aria-hidden />
              {generating ? "Generando MP3…" : room.narrationAudioPath ? "Regenerar voz IA" : "Generar voz"}
            </Button>

            {room.narrationAudioPath && (
              <Button
                variant="ghost"
                onClick={() => narratorRef.current?.previewMp3(room.narrationAudioPath ?? "")}
                className="px-2.5 text-xs text-emerald-700 hover:bg-emerald-50"
              >
                <CheckCircle2 className="size-3.5" aria-hidden /> Escuchar MP3
              </Button>
            )}
          </div>
        </div>
      </div>

      {!ttsStatus.available && (
        <p className="mt-2.5 text-xs text-amber-700">
          Sin API key en <code>.env.local</code>: el botón «Generar voz» está desactivado, pero el visor usará la voz
          gratuita del navegador (es-ES).
        </p>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
