"use client";

export type AutopilotStatus = "idle" | "running" | "paused";

export interface AutopilotOptions {
  /** Orden de IDs de estancias a recorrer. */
  getRoomIds: () => string[];
  /** Segundos mínimos por estancia. */
  secondsPerRoom: number;
  /**
   * Llamado al llegar a una estancia (o iniciar en ella).
   * Debe devolver la promesa de narración (o resuelta si no hay voz) para esperar a que termine.
   */
  onEnterRoom: (roomId: string, isFirst: boolean) => Promise<void>;
  onStatusChange: (status: AutopilotStatus) => void;
}

/**
 * Máquina de estados del tour automático (reutilizable en FOTOS y 3D).
 * En cada estancia espera al menos `secondsPerRoom` y a que termine la narración antes de avanzar.
 * Cualquier interacción del usuario puede llamar a `pause()` y detiene el ciclo al instante.
 */
export class AutopilotController {
  private status: AutopilotStatus = "idle";
  private runId = 0;
  private timer: number | null = null;
  private readonly opts: AutopilotOptions;

  constructor(opts: AutopilotOptions) {
    this.opts = opts;
  }

  get currentStatus(): AutopilotStatus {
    return this.status;
  }

  /** Inicia (o reanuda) el recorrido desde `startRoomId`. */
  start(startRoomId?: string): void {
    const ids = this.opts.getRoomIds();
    if (ids.length === 0) return;

    const startIndex = startRoomId ? Math.max(0, ids.indexOf(startRoomId)) : 0;
    const myRun = ++this.runId;
    this.clearTimer();
    this.setStatus("running");

    void this.loop(myRun, startIndex);
  }

  pause(): void {
    if (this.status !== "running") return;
    this.runId++;
    this.clearTimer();
    this.setStatus("paused");
  }

  stop(): void {
    this.runId++;
    this.clearTimer();
    this.setStatus("idle");
  }

  dispose(): void {
    this.stop();
  }

  private setStatus(next: AutopilotStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.opts.onStatusChange(next);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private waitMs(ms: number, expectedRun: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.timer = window.setTimeout(() => {
        this.timer = null;
        resolve(this.runId === expectedRun);
      }, ms);
    });
  }

  private async loop(myRun: number, startIndex: number): Promise<void> {
    const ids = this.opts.getRoomIds();
    const minMs = Math.max(1, this.opts.secondsPerRoom) * 1000;

    for (let i = startIndex; i < ids.length; i++) {
      if (this.runId !== myRun) return;
      const roomId = ids[i];
      const narrationPromise = this.opts.onEnterRoom(roomId, i === startIndex);
      const timerPromise = this.waitMs(minMs, myRun);

      await Promise.all([narrationPromise, timerPromise]);
      if (this.runId !== myRun) return;
    }

    if (this.runId === myRun) {
      this.setStatus("idle");
    }
  }
}
