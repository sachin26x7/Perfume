"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";

export interface ViewportSprayPayload {
  screenX: number;
  screenY: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  tintHex?: string;
}

interface SprayContextValue {
  emitViewportSpray: (payload: ViewportSprayPayload) => void;
  clearViewportSpray: () => void;
}

const SprayContext = createContext<SprayContextValue>({
  emitViewportSpray: () => {},
  clearViewportSpray: () => {},
});

export function useViewportSpray() {
  return useContext(SprayContext);
}

interface Droplet {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  drag: number;
  baseRadius: number;
  age: number;
  lifetime: number;
  maxAlpha: number;
  seed: number;
  kind: 0 | 1 | 2; // 0 = crisp micro droplet, 1 = refracted foreground lens droplet, 2 = tinted fine mist
  tint: string;
}

const MAX_ACTIVE_DROPLETS = 3400;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  if (Number.isNaN(num)) return [232, 198, 134];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function createDropletSprites(tintHex: string) {
  const [r, g, b] = hexToRgb(tintHex);
  const size = 64;
  const half = size / 2;

  // Sprite 0: Crisp sunlit micro-droplet with bright core
  const c0 = document.createElement("canvas");
  c0.width = size;
  c0.height = size;
  const ctx0 = c0.getContext("2d")!;
  const grad0 = ctx0.createRadialGradient(half, half, 0, half, half, half);
  grad0.addColorStop(0, "rgba(255, 252, 244, 1)");
  grad0.addColorStop(0.22, "rgba(255, 244, 220, 0.78)");
  grad0.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.22)`);
  grad0.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx0.fillStyle = grad0;
  ctx0.fillRect(0, 0, size, size);

  // Sprite 1: Foreground refraction-like hollow micro-sphere with specular crescent
  const c1 = document.createElement("canvas");
  c1.width = size;
  c1.height = size;
  const ctx1 = c1.getContext("2d")!;
  const grad1 = ctx1.createRadialGradient(half, half, half * 0.25, half, half, half);
  grad1.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.04)`);
  grad1.addColorStop(0.62, `rgba(${r}, ${g}, ${b}, 0.14)`);
  grad1.addColorStop(0.84, "rgba(255, 246, 224, 0.55)");
  grad1.addColorStop(1, "rgba(255, 246, 224, 0)");
  ctx1.fillStyle = grad1;
  ctx1.beginPath();
  ctx1.arc(half, half, half - 1, 0, Math.PI * 2);
  ctx1.fill();
  // Specular glint dot on upper-left rim
  const glint = ctx1.createRadialGradient(half * 0.65, half * 0.65, 0, half * 0.65, half * 0.65, half * 0.28);
  glint.addColorStop(0, "rgba(255, 255, 255, 0.92)");
  glint.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx1.fillStyle = glint;
  ctx1.fillRect(0, 0, size, size);

  // Sprite 2: Tinted ultra-fine refracted aerosol shimmer
  const c2 = document.createElement("canvas");
  c2.width = size;
  c2.height = size;
  const ctx2 = c2.getContext("2d")!;
  const grad2 = ctx2.createRadialGradient(half, half, 0, half, half, half);
  grad2.addColorStop(0, `rgba(${Math.min(255, r + 40)}, ${Math.min(255, g + 35)}, ${Math.min(255, b + 30)}, 0.55)`);
  grad2.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.22)`);
  grad2.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx2.fillStyle = grad2;
  ctx2.fillRect(0, 0, size, size);

  return [c0, c1, c2] as const;
}

export function SprayProvider({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dropletsRef = useRef<Droplet[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const spriteCacheRef = useRef<Map<string, readonly [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]>>(new Map());
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener("change", onChange);

    const resize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
    };

    resize();
    window.addEventListener("resize", resize);
    return () => {
      mq.removeEventListener("change", onChange);
      window.removeEventListener("resize", resize);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      spriteCacheRef.current.clear();
    };
  }, []);

  const getSprites = useCallback((tint: string) => {
    let entry = spriteCacheRef.current.get(tint);
    if (!entry) {
      entry = createDropletSprites(tint);
      spriteCacheRef.current.set(tint, entry);
    }
    return entry;
  }, []);

  const stepLoop = useCallback((now: number) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      rafRef.current = null;
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      rafRef.current = null;
      return;
    }

    const dt = lastTimeRef.current ? Math.min((now - lastTimeRef.current) / 1000, 0.05) : 0.016;
    lastTimeRef.current = now;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.width;
    const height = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.scale(dpr, dpr);
    ctx.globalCompositeOperation = "screen";

    const list = dropletsRef.current;
    const timeSec = now * 0.001;
    let i = 0;

    while (i < list.length) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.lifetime) {
        // Swap-pop removal for O(1) cleanup with zero garbage
        list[i] = list[list.length - 1];
        list.pop();
        continue;
      }

      const progress = p.age / p.lifetime;
      const dragFactor = Math.exp(-p.drag * dt);
      p.vx *= dragFactor;
      p.vy *= dragFactor;
      p.vz *= dragFactor;

      // Natural ambient air turbulence & gentle upward fragrance lift + gravity settling on heavier droplets
      const airFactor = Math.min(1, p.age * 1.8);
      const swirlX = Math.sin(timeSec * 2.1 + p.seed * 37.0) * 34.0 * airFactor;
      const swirlY =
        (Math.cos(timeSec * 1.7 + p.seed * 23.0) * 26.0 - 14.0 + (p.kind === 1 ? 18.0 : 0)) *
        airFactor;

      p.x += (p.vx + swirlX) * dt;
      p.y += (p.vy + swirlY) * dt;
      p.z += p.vz * dt;

      // Birth & gradual evaporation curve over 3-5 seconds
      const birth = Math.min(1, p.age / 0.08);
      const fade = Math.pow(1 - progress, 1.65);
      const shimmer =
        p.kind === 0 ? 0.78 + 0.22 * Math.sin(timeSec * 13.0 + p.seed * 51.0) : 1.0;

      const alpha = p.maxAlpha * birth * fade * shimmer;
      if (alpha > 0.004) {
        const perspectiveScale = Math.max(0.4, 1 + p.z * 1.9);
        const radius = p.baseRadius * perspectiveScale * (1 + progress * 0.45);
        const sprites = getSprites(p.tint);
        const sprite = sprites[p.kind];

        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(sprite, p.x - radius, p.y - radius, radius * 2, radius * 2);
      }

      i += 1;
    }

    ctx.globalAlpha = 1;

    if (list.length > 0) {
      rafRef.current = requestAnimationFrame(stepLoop);
    } else {
      ctx.clearRect(0, 0, width, height);
      lastTimeRef.current = 0;
      rafRef.current = null;
    }
  }, [getSprites]);

  const emitViewportSpray = useCallback(
    ({
      screenX,
      screenY,
      dirX,
      dirY,
      dirZ,
      tintHex = "#e8c47a",
    }: ViewportSprayPayload) => {
      const reduced = reducedMotionRef.current;
      const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
      const vh = typeof window !== "undefined" ? window.innerHeight : 800;
      const viewportScale = Math.max(0.72, Math.min(1.35, Math.hypot(vw, vh) / 1450));

      // Normalize 3D screen-space spray vector
      const len = Math.hypot(dirX, dirY, dirZ) || 1;
      const fx = dirX / len;
      const fy = dirY / len;
      const fz = dirZ / len;

      // Orthonormal basis around spray direction
      const refX = Math.abs(fy) > 0.9 ? 1 : 0;
      const refY = Math.abs(fy) > 0.9 ? 0 : 1;
      const refZ = 0;

      // right = ref x forward
      let rx = refY * fz - refZ * fy;
      let ry = refZ * fx - refX * fz;
      let rz = refX * fy - refY * fx;
      const rLen = Math.hypot(rx, ry, rz) || 1;
      rx /= rLen;
      ry /= rLen;
      rz /= rLen;

      // up = forward x right
      const ux = fy * rz - fz * ry;
      const uy = fz * rx - fx * rz;
      const uz = fx * ry - fy * rx;

      const emitCount = reduced ? 280 : vw < 650 ? 850 : 1350;
      const list = dropletsRef.current;

      // Trim oldest droplets smoothly if user sprays rapidly many times
      if (list.length + emitCount > MAX_ACTIVE_DROPLETS) {
        const overflow = list.length + emitCount - MAX_ACTIVE_DROPLETS;
        list.splice(0, Math.min(overflow, list.length));
      }

      for (let i = 0; i < emitCount; i += 1) {
        const role = Math.random();
        const kind: 0 | 1 | 2 = role < 0.42 ? 0 : role < 0.58 ? 1 : 2;

        const maxCone = kind === 0 ? 0.24 : kind === 1 ? 0.58 : 0.46;
        const coneAngle = Math.pow(Math.random(), 0.72) * maxCone;
        const phi = Math.random() * Math.PI * 2;
        const sinC = Math.sin(coneAngle);
        const cosC = Math.cos(coneAngle);
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);

        const vxDir = fx * cosC + (rx * cosP + ux * sinP) * sinC;
        const vyDir = fy * cosC + (ry * cosP + uy * sinP) * sinC;
        const vzDir = fz * cosC + (rz * cosP + uz * sinP) * sinC;

        const speed =
          (kind === 0
            ? 880 + Math.random() * 1150
            : kind === 1
              ? 420 + Math.random() * 680
              : 540 + Math.random() * 920) * viewportScale;

        // Slight upward/sideways buoyancy bias so mist blooms gracefully across the viewport
        const upwardBias = -45 - Math.random() * 95;
        const forwardDepthBias = kind === 1 ? 0.55 + Math.random() * 0.75 : (Math.random() - 0.35) * 0.45;

        list.push({
          x: screenX + (Math.random() - 0.5) * 6,
          y: screenY + (Math.random() - 0.5) * 6,
          z: 0,
          vx: vxDir * speed,
          vy: vyDir * speed + upwardBias,
          vz: vzDir * 0.8 + forwardDepthBias,
          drag: kind === 0 ? 2.15 + Math.random() * 0.65 : 1.55 + Math.random() * 0.65,
          baseRadius:
            kind === 0
              ? 2.2 + Math.random() * 2.8
              : kind === 1
                ? 5.5 + Math.random() * 6.5
                : 3.4 + Math.random() * 4.4,
          age: -Math.random() * 0.08, // subtle 80ms burst stagger
          lifetime: reduced
            ? 1.4 + Math.random() * 0.6
            : kind === 1
              ? 3.4 + Math.random() * 1.4
              : 3.0 + Math.random() * 1.6,
          maxAlpha:
            kind === 0
              ? 0.45 + Math.random() * 0.35
              : kind === 1
                ? 0.14 + Math.random() * 0.14
                : 0.18 + Math.random() * 0.18,
          seed: Math.random(),
          kind,
          tint: tintHex,
        });
      }

      if (rafRef.current === null) {
        lastTimeRef.current = 0;
        rafRef.current = requestAnimationFrame(stepLoop);
      }
    },
    [stepLoop],
  );

  const clearViewportSpray = useCallback(() => {
    dropletsRef.current.length = 0;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastTimeRef.current = 0;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  }, []);

  return (
    <SprayContext.Provider value={{ emitViewportSpray, clearViewportSpray }}>
      {children}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          width: "100vw",
          height: "100vh",
          pointerEvents: "none",
          zIndex: 45,
        }}
      />
    </SprayContext.Provider>
  );
}
