"use client";

import { ContactShadows } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { GoldenDust } from "@/components/perfume/GoldenDust";
import {
  PerfumeMistShader,
  type PerfumeMistHandle,
} from "@/components/perfume/PerfumeMistShader";
import { PERFUMES, type PerfumeProduct } from "@/data/perfumes";
import { EnvironmentLighting } from "./EnvironmentLighting";
import { PerfumeModel } from "./PerfumeModel";
import { usePerfumeInteraction } from "./usePerfumeInteraction";

export type AuthShowcaseVariant = "login" | "register" | "forgot" | "admin";

interface AuthShowcase3DProps {
  variant: AuthShowcaseVariant;
}

const VARIANT_CONFIG: Record<
  AuthShowcaseVariant,
  { slug: string; eyebrow: string; caption: string; defaultYaw: number }
> = {
  login: {
    slug: "dior-jadore",
    eyebrow: "SIGNATURE EDITION · N° 02",
    caption: "Luminous floral amphora in sculpted 24k amber light.",
    defaultYaw: -0.42,
  },
  register: {
    slug: "tom-ford-oud-wood",
    eyebrow: "PRIVATE BLEND · N° 12",
    caption: "Smoked agarwood & tonka bean flacon, crafted for your salon.",
    defaultYaw: 0.36,
  },
  forgot: {
    slug: "chanel-no5",
    eyebrow: "ARCHIVAL EDITION · N° 03",
    caption: "Faceted crystal flacon with timeless May rose accords.",
    defaultYaw: -0.28,
  },
  admin: {
    slug: "bleu-de-chanel",
    eyebrow: "ATELIER ADMINISTRATION · N° 04",
    caption: "Sapphire glass architecture for private collection curation.",
    defaultYaw: -0.35,
  },
};

function SuspenseLoadingProbe({
  onLoadingChange,
}: {
  onLoadingChange: (loading: boolean) => void;
}) {
  useEffect(() => {
    onLoadingChange(true);
    return () => onLoadingChange(false);
  }, [onLoadingChange]);
  return null;
}

class StageErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function CursorReactiveRig({
  pointerRef,
  reducedMotion,
  baseYaw,
  children,
}: {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
  baseYaw: number;
  children: ReactNode;
}) {
  const rigRef = useRef<THREE.Group>(null);
  const floatPhaseRef = useRef(0);

  useFrame((_, delta) => {
    const g = rigRef.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);

    if (!reducedMotion) {
      floatPhaseRef.current += dt * 1.15;
    }

    const floatY = reducedMotion ? 0 : Math.sin(floatPhaseRef.current) * 0.055;
    const targetYaw = baseYaw + (reducedMotion ? 0 : pointerRef.current.x * 0.42);
    const targetPitch = reducedMotion ? 0 : -pointerRef.current.y * 0.16;

    g.position.y = THREE.MathUtils.damp(g.position.y, floatY, 4.5, dt);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, targetYaw, 5.5, dt);
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, targetPitch, 5.5, dt);
  });

  return <group ref={rigRef}>{children}</group>;
}

function StageContent({
  product,
  baseYaw,
  pointerRef,
  reducedMotion,
  isMobile,
  sprayKey,
  capOpen,
  isSwinging,
  onInteract,
  onHoverChange,
  onLoadingChange,
}: {
  product: PerfumeProduct;
  baseYaw: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
  isMobile: boolean;
  sprayKey: number;
  capOpen: boolean;
  isSwinging: boolean;
  onInteract: () => void;
  onHoverChange: (hovered: boolean) => void;
  onLoadingChange: (loading: boolean) => void;
}) {
  const mistRef = useRef<PerfumeMistHandle>(null);

  const handleLocalMist = useCallback((origin: THREE.Vector3, dir: THREE.Vector3) => {
    mistRef.current?.emit(origin, dir);
  }, []);

  return (
    <>
      <EnvironmentLighting
        mode="atelier"
        hovered={false}
        sprayPulseKey={sprayKey}
        reducedMotion={reducedMotion}
      />
      <GoldenDust reducedMotion={reducedMotion} count={isMobile ? 36 : 72} />

      <CursorReactiveRig
        pointerRef={pointerRef}
        reducedMotion={reducedMotion}
        baseYaw={baseYaw}
      >
        <Suspense fallback={<SuspenseLoadingProbe onLoadingChange={onLoadingChange} />}>
          <PerfumeModel
            key={product.id}
            product={product}
            sprayKey={sprayKey}
            capRemoved={capOpen}
            isSwinging={isSwinging}
            reducedMotion={reducedMotion}
            interactive
            defaultYaw={0}
            scale={1.06}
            onRequestInteract={onInteract}
            onHoverChange={onHoverChange}
            onLocalMistEmit={handleLocalMist}
          />
        </Suspense>
      </CursorReactiveRig>

      <PerfumeMistShader ref={mistRef} reducedMotion={reducedMotion} />

      {!isMobile && (
        <ContactShadows
          position={[0, -1.72, 0]}
          opacity={0.55}
          scale={7}
          blur={2.4}
          far={4}
          color="#050403"
        />
      )}
    </>
  );
}

export function AuthShowcase3D({ variant }: AuthShowcase3DProps) {
  const cfg = VARIANT_CONFIG[variant];
  const product = useMemo(
    () => PERFUMES.find((p) => p.slug === cfg.slug) ?? PERFUMES[0],
    [cfg.slug],
  );

  const pointerRef = useRef({ x: 0, y: 0 });
  const [webglSupported, setWebglSupported] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [loading, setLoading] = useState(false);
  const contextCleanupRef = useRef<(() => void) | null>(null);

  const { sprayKey, capOpen, isSwinging, handleBottleInteract } =
    usePerfumeInteraction(`auth-${variant}-${product.id}`, {
      supportsCapAnimation: product.hasRemovableCap,
      supportsSprayAnimation: true,
    });

  useEffect(() => {
    try {
      const testCanvas = document.createElement("canvas");
      const gl =
        testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
      if (!gl) setWebglSupported(false);
    } catch {
      setWebglSupported(false);
    }

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);

    const syncViewport = () => {
      setIsMobile(
        window.innerWidth < 768 ||
          Boolean(window.matchMedia?.("(pointer: coarse)")?.matches),
      );
    };
    syncViewport();
    window.addEventListener("resize", syncViewport, { passive: true });

    return () => {
      mq.removeEventListener("change", onChange);
      window.removeEventListener("resize", syncViewport);
      contextCleanupRef.current?.();
    };
  }, []);

  const fallbackPanel = (
    <div
      style={{
        height: "100%",
        display: "grid",
        placeItems: "center",
        padding: "36px",
        textAlign: "center",
        background:
          "radial-gradient(ellipse at 50% 45%, rgba(193,160,108,0.16), #0d0b09 70%)",
      }}
    >
      <div>
        <p style={{ margin: "0 0 10px", fontSize: "10px", letterSpacing: "0.2em", color: "#c1a06c" }}>
          {cfg.eyebrow}
        </p>
        <p style={{ margin: 0, fontFamily: '"Italiana", serif', fontSize: "34px", color: "#f3ead9" }}>
          {product.brand} · {product.name}
        </p>
      </div>
    </div>
  );

  return (
    <div
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerRef.current.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      }}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: "360px",
        cursor: hovered ? "pointer" : "default",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "12% 18%",
          borderRadius: "50%",
          background: `radial-gradient(circle, ${product.accentColor}28 0%, rgba(193,160,108,0.07) 42%, transparent 72%)`,
          filter: "blur(32px)",
          pointerEvents: "none",
        }}
      />

      {!webglSupported ? (
        fallbackPanel
      ) : (
        <StageErrorBoundary fallback={fallbackPanel}>
          <Canvas
            dpr={isMobile ? [1, 1.35] : [1, 2]}
            camera={{ position: [0, 0.25, 5.8], fov: 34, near: 0.1, far: 40 }}
            shadows={!isMobile}
            gl={{
              alpha: true,
              antialias: !isMobile,
              powerPreference: "high-performance",
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.08,
            }}
            onCreated={({ gl }) => {
              contextCleanupRef.current?.();
              const dom = gl.domElement;
              const onLost = (e: Event) => {
                e.preventDefault();
                setContextLost(true);
              };
              const onRestored = () => setContextLost(false);
              dom.addEventListener("webglcontextlost", onLost, false);
              dom.addEventListener("webglcontextrestored", onRestored, false);
              contextCleanupRef.current = () => {
                dom.removeEventListener("webglcontextlost", onLost, false);
                dom.removeEventListener("webglcontextrestored", onRestored, false);
              };
            }}
          >
            <StageContent
              product={product}
              baseYaw={cfg.defaultYaw}
              pointerRef={pointerRef}
              reducedMotion={reducedMotion}
              isMobile={isMobile}
              sprayKey={sprayKey}
              capOpen={capOpen}
              isSwinging={isSwinging}
              onInteract={handleBottleInteract}
              onHoverChange={setHovered}
              onLoadingChange={setLoading}
            />
          </Canvas>
        </StageErrorBoundary>
      )}

      {contextLost && webglSupported && (
        <div
          role="status"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            pointerEvents: "none",
            color: "#cbb07a",
            fontFamily: '"Italiana", serif',
            fontSize: "14px",
            letterSpacing: "0.06em",
            background: "rgba(10, 9, 8, 0.72)",
          }}
        >
          Restoring 3D studio...
        </div>
      )}

      {loading && webglSupported && (
        <div
          aria-live="polite"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            pointerEvents: "none",
            color: "#cbb07a",
            fontFamily: '"Italiana", serif',
            fontSize: "15px",
            letterSpacing: "0.08em",
          }}
        >
          Preparing flacon...
        </div>
      )}

      <div
        style={{
          position: "absolute",
          left: "24px",
          right: "24px",
          bottom: "22px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: "12px",
          pointerEvents: "none",
        }}
      >
        <div>
          <p
            style={{
              margin: "0 0 4px",
              fontSize: "9px",
              letterSpacing: "0.2em",
              color: "#c1a06c",
            }}
          >
            {cfg.eyebrow}
          </p>
          <p style={{ margin: 0, fontSize: "12px", color: "#bdb4a5" }}>{cfg.caption}</p>
        </div>
      </div>
    </div>
  );
}
