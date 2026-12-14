// Solo servidor: ejecuta un proceso externo línea a línea, cancelable con AbortSignal.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

export interface RunOptions {
  cwd?: string;
  signal: AbortSignal;
  onLine?: (line: string) => void;
}

export class ProcessError extends Error {
  constructor(
    message: string,
    readonly lastLines: string[],
  ) {
    super(message);
    this.name = "ProcessError";
  }
}

export class CancelledError extends Error {
  constructor() {
    super("Cancelado");
    this.name = "CancelledError";
  }
}

const TAIL = 30;

/** Ejecuta `cmd` y resuelve con la salida si termina con código 0. El grupo de procesos se mata al cancelar. */
export function runProcess(cmd: string, args: readonly string[], opts: RunOptions): Promise<string[]> {
  if (opts.signal.aborted) return Promise.reject(new CancelledError());

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: opts.cwd, stdio: ["ignore", "pipe", "pipe"], detached: true });
    const tail: string[] = [];
    const push = (raw: string) => {
      // Las barras de progreso usan \r: nos quedamos con el último trozo.
      const line = raw.split("\r").pop()?.trim();
      if (!line) return;
      tail.push(line);
      if (tail.length > TAIL) tail.shift();
      opts.onLine?.(line);
    };
    createInterface({ input: child.stdout }).on("line", push);
    createInterface({ input: child.stderr }).on("line", push);

    const kill = () => {
      if (child.pid === undefined) return;
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
    };
    opts.signal.addEventListener("abort", kill, { once: true });

    child.on("error", (err) => {
      opts.signal.removeEventListener("abort", kill);
      reject(new ProcessError(`No se pudo ejecutar ${cmd}: ${err.message}`, tail));
    });
    child.on("close", (code, sig) => {
      opts.signal.removeEventListener("abort", kill);
      if (opts.signal.aborted) return reject(new CancelledError());
      if (code === 0) return resolve(tail);
      reject(new ProcessError(`${cmd.split("/").pop()} terminó con error (${code ?? sig})`, tail));
    });
  });
}

/** Ejecuta tareas asíncronas con concurrencia limitada, respetando la cancelación. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  signal: AbortSignal,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      if (signal.aborted) throw new CancelledError();
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
