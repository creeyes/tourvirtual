"use client";

import nipplejs from "nipplejs";
import * as THREE from "three";
import type { Polygon2D } from "@/lib/types";

const WALK_SPEED = 1.4; // m/s (paso tranquilo dentro de casa)
const RUN_MULTIPLIER = 2.0;
const LOOK_SENSITIVITY = 0.0024;
const TOUCH_LOOK_SENSITIVITY = 0.0042;
const MAX_PITCH = Math.PI * 0.44;
const TELEPORT_DURATION = 0.6; // segundos

/** Rectángulo caminable en el plano XZ. */
export interface WalkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Caja XZ de la zona caminable guardada (polígono) o null si no hay. */
export function boundsFromWalkable(polygon: Polygon2D | null): WalkBounds | null {
  if (!polygon || polygon.length < 3) return null;
  const xs = polygon.map((p) => p[0]);
  const zs = polygon.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

interface ControlsOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
  joystickZone?: HTMLElement | null;
  eyeHeight: number;
  enablePointerLock?: boolean;
  bounds?: WalkBounds | null;
  onPointerLockChange?: (locked: boolean) => void;
}

/**
 * Controles 3D en primera persona (PC + móvil + teletransporte + giroscopio HTTPS).
 * Todos los vectores, rayos y planos se prealocan una sola vez (cero allocations por frame).
 */
export class WalkControls {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly enablePointerLock: boolean;
  private readonly onPointerLockChange?: (locked: boolean) => void;

  private eyeHeight: number;
  private bounds: WalkBounds | null;
  private yaw: number;
  private pitch = 0;
  private pointerLocked = false;
  private dragLookPointerId: number | null = null;
  private lastDragX = 0;
  private lastDragY = 0;
  private lastTapTime = 0;
  private lastTapX = 0;
  private lastTapY = 0;

  // Entradas de teclado y joystick
  private readonly keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private joystick: ReturnType<typeof nipplejs.create> | null = null;

  // Giroscopio (solo HTTPS)
  private gyroEnabled = false;
  private gyroBaseAlpha: number | null = null;
  private gyroBaseYaw = 0;

  // Teletransporte (lerp 0.6 s)
  private teleportActive = false;
  private teleportElapsed = 0;
  private readonly teleportStart = new THREE.Vector3();
  private readonly teleportEnd = new THREE.Vector3();

  // Objetos reutilizables (cero allocations por frame)
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly move = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hitPoint = new THREE.Vector3();

  constructor(opts: ControlsOptions) {
    this.camera = opts.camera;
    this.domElement = opts.domElement;
    this.eyeHeight = opts.eyeHeight;
    this.bounds = opts.bounds ?? null;
    this.enablePointerLock = opts.enablePointerLock ?? true;
    this.onPointerLockChange = opts.onPointerLockChange;
    this.yaw = opts.camera.rotation.y;
    this.pitch = opts.camera.rotation.x;

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    document.addEventListener("pointerlockchange", this.onLockChange);
    document.addEventListener("mousemove", this.onMouseMove);
    this.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.domElement.addEventListener("pointermove", this.onPointerMove);
    this.domElement.addEventListener("pointerup", this.onPointerUp);
    this.domElement.addEventListener("pointercancel", this.onPointerUp);
    this.domElement.addEventListener("dblclick", this.onDoubleClick);

    if (opts.joystickZone) {
      this.joystick = nipplejs.create({
        zone: opts.joystickZone,
        mode: "static",
        position: { left: "50%", top: "50%" },
        color: "#2f80ed",
        size: 104,
      });
      this.joystick.on("move", (evt) => {
        const vec = evt.data?.vector;
        if (!vec) return;
        this.joyX = vec.x;
        this.joyY = vec.y;
      });
      this.joystick.on("end", () => {
        this.joyX = 0;
        this.joyY = 0;
      });
    }
  }

  setEyeHeight(eyeHeight: number): void {
    this.eyeHeight = eyeHeight;
    this.camera.position.y = eyeHeight;
  }

  setBounds(bounds: WalkBounds | null): void {
    this.bounds = bounds;
  }

  /** Coloca la cámara en un punto y orientación (p. ej. el inicio del recorrido). */
  setPose(x: number, z: number, yaw: number, pitch = 0): void {
    this.teleportActive = false;
    this.camera.position.set(x, this.eyeHeight, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.camera.rotation.set(pitch, yaw, 0, "YXZ");
  }

  requestPointerLock(): void {
    if (!this.enablePointerLock) return;
    if (document.pointerLockElement !== this.domElement) {
      this.domElement.requestPointerLock?.();
    }
  }

  /** Activa o desactiva el giroscopio (solo disponible bajo HTTPS). */
  async setGyroEnabled(enabled: boolean): Promise<boolean> {
    if (!window.isSecureContext || typeof DeviceOrientationEvent === "undefined") {
      return false;
    }
    if (!enabled) {
      window.removeEventListener("deviceorientation", this.onDeviceOrientation);
      this.gyroEnabled = false;
      this.gyroBaseAlpha = null;
      return false;
    }

    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };
    if (typeof devOrient.requestPermission === "function") {
      const permission = await devOrient.requestPermission().catch(() => "denied" as const);
      if (permission !== "granted") return false;
    }

    this.gyroBaseAlpha = null;
    this.gyroBaseYaw = this.yaw;
    this.gyroEnabled = true;
    window.addEventListener("deviceorientation", this.onDeviceOrientation);
    return true;
  }

  /** Llamar en cada frame con delta en segundos. Cero allocations. */
  update(delta: number): void {
    // 1. Teletransporte suave (lerp 0.6 s)
    if (this.teleportActive) {
      this.teleportElapsed += delta;
      const t = Math.min(1, this.teleportElapsed / TELEPORT_DURATION);
      const eased = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.teleportStart, this.teleportEnd, eased);
      this.camera.position.y = this.eyeHeight;
      if (t >= 1) this.teleportActive = false;
    }

    // 2. Movimiento WASD / flechas / joystick en el plano XZ
    let inputForward = this.joyY;
    let inputRight = this.joyX;

    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) inputForward += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) inputForward -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) inputRight += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) inputRight -= 1;

    if (inputForward !== 0 || inputRight !== 0) {
      this.teleportActive = false;
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      this.forward.set(-sinY, 0, -cosY);
      this.right.set(cosY, 0, -sinY);

      this.move.set(0, 0, 0).addScaledVector(this.forward, inputForward).addScaledVector(this.right, inputRight);
      const len = this.move.length();
      if (len > 1) this.move.divideScalar(len);

      const running = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
      const speed = WALK_SPEED * (running ? RUN_MULTIPLIER : 1);
      this.camera.position.addScaledVector(this.move, speed * delta);
    }

    // 3. Límites de la casa, altura de ojos y orientación
    if (this.bounds) {
      const p = this.camera.position;
      p.x = Math.min(this.bounds.maxX, Math.max(this.bounds.minX, p.x));
      p.z = Math.min(this.bounds.maxZ, Math.max(this.bounds.minZ, p.z));
    }
    this.camera.position.y = this.eyeHeight;
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    document.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("deviceorientation", this.onDeviceOrientation);
    this.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.domElement.removeEventListener("pointermove", this.onPointerMove);
    this.domElement.removeEventListener("pointerup", this.onPointerUp);
    this.domElement.removeEventListener("pointercancel", this.onPointerUp);
    this.domElement.removeEventListener("dblclick", this.onDoubleClick);
    this.joystick?.destroy();
    this.joystick = null;
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock?.();
    }
  }

  private teleportAtClientPoint(clientX: number, clientY: number): void {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.floorPlane, this.hitPoint);
    if (!hit) return;

    // Limitar teletransporte a un radio razonable (25 m)
    const dx = this.hitPoint.x - this.camera.position.x;
    const dz = this.hitPoint.z - this.camera.position.z;
    if (dx * dx + dz * dz > 25 * 25) return;

    this.teleportStart.copy(this.camera.position);
    this.teleportEnd.set(this.hitPoint.x, this.eyeHeight, this.hitPoint.z);
    this.teleportElapsed = 0;
    this.teleportActive = true;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.domElement;
    this.onPointerLockChange?.(this.pointerLocked);
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.yaw -= e.movementX * LOOK_SENSITIVITY;
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch - e.movementY * LOOK_SENSITIVITY));
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === "touch") {
      const now = performance.now();
      const dist = Math.hypot(e.clientX - this.lastTapX, e.clientY - this.lastTapY);
      if (now - this.lastTapTime < 320 && dist < 36) {
        this.teleportAtClientPoint(e.clientX, e.clientY);
        this.lastTapTime = 0;
        return;
      }
      this.lastTapTime = now;
      this.lastTapX = e.clientX;
      this.lastTapY = e.clientY;
    }

    if (this.dragLookPointerId === null) {
      this.dragLookPointerId = e.pointerId;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.domElement.setPointerCapture?.(e.pointerId);
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.pointerLocked || this.dragLookPointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastDragX;
    const dy = e.clientY - this.lastDragY;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;

    const sens = e.pointerType === "touch" ? TOUCH_LOOK_SENSITIVITY : LOOK_SENSITIVITY * 1.4;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch - dy * sens));
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.dragLookPointerId === e.pointerId) {
      this.dragLookPointerId = null;
    }
  };

  private readonly onDoubleClick = (e: MouseEvent): void => {
    if (this.pointerLocked) return;
    this.teleportAtClientPoint(e.clientX, e.clientY);
  };

  private readonly onDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (!this.gyroEnabled || e.alpha === null || e.beta === null) return;
    const alphaRad = THREE.MathUtils.degToRad(e.alpha);
    if (this.gyroBaseAlpha === null) {
      this.gyroBaseAlpha = alphaRad;
      this.gyroBaseYaw = this.yaw;
    }
    this.yaw = this.gyroBaseYaw + (alphaRad - this.gyroBaseAlpha);
    const betaRad = THREE.MathUtils.degToRad(e.beta - 90);
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, betaRad));
  };
}
