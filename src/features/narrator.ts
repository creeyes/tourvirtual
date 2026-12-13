"use client";

import { fileUrl } from "@/lib/fileUrl";

/** WAV silencioso mínimo (44 bytes) para desbloquear el único Audio en Safari iOS en el primer toque. */
const SILENT_WAV =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export interface NarrationItem {
  audioPath?: string | null;
  text?: string | null;
}

/**
 * Motor de narración independiente del modo (FOTOS y 3D).
 * - Un único elemento Audio reutilizado para todos los MP3 (requisito de Safari iOS).
 * - No narra nada hasta la primera interacción del usuario (`unlock()`).
 * - Usa el MP3 cacheado si existe y, si no, Web Speech API en `es-ES`.
 */
export class Narrator {
  private audio: HTMLAudioElement | null = null;
  private unlocked = false;
  private muted = false;
  private token = 0;
  private pendingResolve: (() => void) | null = null;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    if (typeof window !== "undefined") {
      this.audio = new Audio();
      this.audio.preload = "auto";
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  /** Llamar dentro de un evento de interacción del usuario (click/pointerdown/keydown). */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    if (!this.audio) return;
    this.audio.src = SILENT_WAV;
    void this.audio.play().catch(() => {
      // Si el navegador aún no permite audio, se reintentará al reproducir.
    });
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stop();
  }

  /** Detiene cualquier narración en curso y resuelve la promesa pendiente. */
  stop(): void {
    this.token++;
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    this.flushPending();
  }

  /** Narra una estancia (MP3 si existe; si no, Web Speech es-ES). Resuelve al terminar o al detenerse. */
  speak(item: NarrationItem): Promise<void> {
    this.stop();
    if (this.muted || !this.unlocked) return Promise.resolve();

    const currentToken = this.token;
    const text = item.text?.trim() ?? "";

    if (item.audioPath && this.audio) {
      return this.playMp3(fileUrl(item.audioPath), currentToken, text);
    }
    if (text) {
      return this.speakWebSpeech(text, currentToken);
    }
    return Promise.resolve();
  }

  /** Vista previa inmediata con Web Speech es-ES (para el botón «Escuchar» del editor). */
  previewWebSpeech(text: string): void {
    const clean = text.trim();
    if (!clean) return;
    this.unlocked = true;
    this.muted = false;
    this.stop();
    void this.speakWebSpeech(clean, this.token);
  }

  /** Vista previa inmediata de un MP3 ya generado (para el editor). */
  previewMp3(audioPath: string): void {
    this.unlocked = true;
    this.muted = false;
    this.stop();
    if (this.audio) {
      void this.playMp3(fileUrl(audioPath), this.token, "");
    }
  }

  dispose(): void {
    this.stop();
    if (this.audio) {
      this.audio.src = "";
      this.audio = null;
    }
  }

  private flushPending(): void {
    const resolve = this.pendingResolve;
    this.pendingResolve = null;
    resolve?.();
  }

  private playMp3(src: string, expectedToken: number, fallbackText: string): Promise<void> {
    const audio = this.audio;
    if (!audio) return Promise.resolve();

    return new Promise<void>((resolve) => {
      this.pendingResolve = resolve;
      const done = () => {
        if (this.token !== expectedToken) return;
        audio.onended = null;
        audio.onerror = null;
        this.flushPending();
      };

      audio.onended = done;
      audio.onerror = () => {
        if (this.token !== expectedToken) return;
        audio.onended = null;
        audio.onerror = null;
        if (fallbackText) {
          void this.speakWebSpeech(fallbackText, expectedToken).then(() => this.flushPending());
        } else {
          this.flushPending();
        }
      };

      audio.src = src;
      audio.currentTime = 0;
      void audio.play().catch(() => {
        if (this.token !== expectedToken) return;
        if (fallbackText) {
          void this.speakWebSpeech(fallbackText, expectedToken).then(() => this.flushPending());
        } else {
          this.flushPending();
        }
      });
    });
  }

  private speakWebSpeech(text: string, expectedToken: number): Promise<void> {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      this.pendingResolve = resolve;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "es-ES";
      utterance.rate = 1;

      const voices = window.speechSynthesis.getVoices();
      const esVoice =
        voices.find((v) => v.lang.toLowerCase() === "es-es") ??
        voices.find((v) => v.lang.toLowerCase().startsWith("es"));
      if (esVoice) utterance.voice = esVoice;

      const finish = () => {
        if (this.token !== expectedToken) return;
        this.flushPending();
      };
      utterance.onend = finish;
      utterance.onerror = finish;

      window.speechSynthesis.speak(utterance);
    });
  }
}
