"use client";

import * as THREE from "three";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import { fileUrl } from "@/lib/fileUrl";
import type { Spawn, SplatTransform } from "@/lib/types";

export interface SplatSceneOptions {
  container: HTMLElement;
  splatPath: string | null;
  transform: SplatTransform | null;
  spawn: Spawn | null;
  eyeHeight: number;
  showFloorGrid?: boolean;
  onProgress?: (percent: number) => void;
  onLoaded?: () => void;
  onError?: (message: string) => void;
  onFps?: (fps: number) => void;
}

export const DEFAULT_TRANSFORM: SplatTransform = {
  position: [0, 0, 0],
  quaternion: [0, 0, 0, 1],
  scale: 1,
};

/**
 * Encapsula Three.js + SparkRenderer + SplatMesh (solo cliente).
 * Cero allocations en el bucle de render y dispose() completo al desmontar.
 */
export class SplatScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly spark: SparkRenderer;
  splat: SplatMesh | null = null;

  private readonly container: HTMLElement;
  private readonly resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private lastTime = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private onTick: ((delta: number) => void) | null = null;
  private onFps?: (fps: number) => void;
  private disposed = false;

  constructor(opts: SplatSceneOptions) {
    this.container = opts.container;
    this.onFps = opts.onFps;

    const width = Math.max(1, opts.container.clientWidth);
    const height = Math.max(1, opts.container.clientHeight);
    const isMobileViewport = window.matchMedia("(pointer: coarse)").matches || width < 768;

    // Spark recomienda antialias: false para máximo rendimiento con Gaussian Splatting.
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.5 : 2));
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0xf8fafc, 1);
    opts.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, width / height, 0.05, 150);
    this.camera.rotation.order = "YXZ";

    const spawnPos = opts.spawn?.pos ?? [0, opts.eyeHeight, 2.5];
    const spawnYaw = opts.spawn?.yaw ?? 0;
    this.camera.position.set(spawnPos[0], opts.eyeHeight, spawnPos[2]);
    this.camera.rotation.set(0, spawnYaw, 0);

    this.spark = new SparkRenderer({ renderer: this.renderer });
    this.scene.add(this.spark);

    if (opts.showFloorGrid) {
      const grid = new THREE.GridHelper(20, 20, 0x2f80ed, 0xcbd5e1);
      grid.position.y = 0;
      this.scene.add(grid);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (opts.splatPath) {
      this.loadSplat(opts.splatPath, opts.transform, opts.onProgress, opts.onLoaded, opts.onError);
    } else {
      opts.onLoaded?.();
    }
  }

  loadSplat(
    splatPath: string,
    transform: SplatTransform | null,
    onProgress?: (percent: number) => void,
    onLoaded?: () => void,
    onError?: (message: string) => void,
  ): void {
    if (this.splat) {
      this.scene.remove(this.splat);
      this.splat.dispose();
      this.splat = null;
    }

    onProgress?.(5);
    const mesh = new SplatMesh({
      url: fileUrl(splatPath),
      lod: true,
      onProgress: (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress?.(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      },
      onLoad: () => {
        if (this.disposed) return;
        onProgress?.(100);
        onLoaded?.();
      },
    });

    this.splat = mesh;
    this.applyTransform(transform ?? DEFAULT_TRANSFORM);
    this.scene.add(mesh);

    void mesh.initialized.catch((err: unknown) => {
      if (this.disposed) return;
      console.error("[SplatScene] Error cargando splat:", err);
      onError?.("No se pudo cargar el archivo 3D. Comprueba que sea un .spz o .ply válido.");
    });
  }

  applyTransform(t: SplatTransform): void {
    if (!this.splat) return;
    this.splat.position.set(t.position[0], t.position[1], t.position[2]);
    this.splat.quaternion.set(t.quaternion[0], t.quaternion[1], t.quaternion[2], t.quaternion[3]);
    this.splat.scale.setScalar(t.scale);
  }

  /** Calcula el desplazamiento vertical para que la base del splat quede en y = 0. */
  computeFloorSnap(current: SplatTransform): SplatTransform {
    if (!this.splat) return current;
    this.splat.updateMatrixWorld(true);
    const box = this.splat.getBoundingBox(true);
    if (box.isEmpty()) return current;
    box.applyMatrix4(this.splat.matrixWorld);
    const deltaY = -box.min.y;
    return {
      ...current,
      position: [current.position[0], Number((current.position[1] + deltaY).toFixed(3)), current.position[2]],
    };
  }

  setEyeHeight(eyeHeight: number): void {
    this.camera.position.y = eyeHeight;
  }

  getSpawn(): Spawn {
    return {
      pos: [
        Number(this.camera.position.x.toFixed(3)),
        Number(this.camera.position.y.toFixed(3)),
        Number(this.camera.position.z.toFixed(3)),
      ],
      yaw: Number(this.camera.rotation.y.toFixed(4)),
    };
  }

  start(onTick: (delta: number) => void): void {
    this.onTick = onTick;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);

      const rawDelta = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const delta = Math.min(rawDelta, 0.1);

      this.onTick?.(delta);
      this.renderer.render(this.scene, this.camera);

      this.fpsFrames++;
      this.fpsAccum += rawDelta;
      if (this.fpsAccum >= 0.5) {
        this.onFps?.(Math.round(this.fpsFrames / this.fpsAccum));
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    if (this.splat) {
      this.scene.remove(this.splat);
      this.splat.dispose();
      this.splat = null;
    }
    this.scene.remove(this.spark);
    this.spark.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }
}
