"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Component,
  forwardRef,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { GoldenDust } from "@/components/perfume/GoldenDust";
import {
  PerfumeMistShader,
  type PerfumeMistHandle,
} from "@/components/perfume/PerfumeMistShader";
import type { PerfumeProduct } from "@/data/perfumes";
import { resolveAssetUrl } from "@/services/api";
import {
  EnvironmentLighting,
  type StudioLightingMode,
} from "./EnvironmentLighting";
import { PerfumeModel } from "./PerfumeModel";

export type CameraAnglePreset = "front" | "side" | "back" | "top" | "base";

export interface PerfumeViewerHandle {
  zoomBy: (delta: number) => void;
  resetView: () => void;
  setAngle: (angle: CameraAnglePreset) => void;
}

export interface PerfumeViewerProps {
  product: PerfumeProduct;
  sprayKey: number;
  capRemoved?: boolean;
  isSwinging?: boolean;
  lightingMode?: StudioLightingMode;
  autoRotate?: boolean;
  showDust?: boolean;
  className?: string;
  onSpray: () => void;
}

const ANGLE_PRESETS: Record<CameraAnglePreset, THREE.Vector3> = {
  front: new THREE.Vector3(0, 0.28, 6.45),
  side: new THREE.Vector3(6.1, 0.28, 0.6),
  back: new THREE.Vector3(0, 0.28, -6.45),
  top: new THREE.Vector3(0, 5.9, 1.3),
  base: new THREE.Vector3(0, -4.4, 3.4),
};

const DEFAULT_TARGET = new THREE.Vector3(0.08, 0.14, 0);
const MIN_DIST = 3.6;
const MAX_DIST = 8.6;

// Safe Suspense probe: avoids @react-three/drei's <Html> creating a nested ReactDOM root
// that synchronously unmounts during React 19 concurrent rendering.
function SuspenseLoadingSignal({
  onLoadingChange,
}: {
  onLoadingChange: (loading: boolean) => void;
}) {
  useEffect(() => {
    onLoadingChange(true);
    return () => {
      onLoadingChange(false);
    };
  }, [onLoadingChange]);

  return null;
}

class ModelErrorBoundary extends Component<
  { productId: string; onError: () => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  componentDidUpdate(prevProps: { productId: string }) {
    if (prevProps.productId !== this.props.productId && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

interface ViewerContentProps {
  product: PerfumeProduct;
  sprayKey: number;
  capRemoved: boolean;
  isSwinging: boolean;
  lightingMode: StudioLightingMode;
  autoRotate: boolean;
  showDust: boolean;
  reducedMotion: boolean;
  isMobile: boolean;
  onSpray: () => void;
  onHoverChange: (hovered: boolean) => void;
  onLoadingChange: (loading: boolean) => void;
  onModelError: () => void;
  apiRef: React.MutableRefObject<PerfumeViewerHandle | null>;
}

function ViewerContent({
  product,
  sprayKey,
  capRemoved,
  isSwinging,
  lightingMode,
  autoRotate,
  showDust,
  reducedMotion,
  isMobile,
  onSpray,
  onHoverChange,
  onLoadingChange,
  onModelError,
  apiRef,
}: ViewerContentProps) {
  const mistRef = useRef<PerfumeMistHandle>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const [hovered, setHovered] = useState(false);
  const targetGoalPosRef = useRef<THREE.Vector3 | null>(null);
  const targetDistRef = useRef<number | null>(null);
  const { camera, size } = useThree();

  // Clear lingering local mist particles whenever switching products
  useEffect(() => {
    mistRef.current?.clear();
  }, [product.id]);

  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    const isCompact = size.width < 520;
    if (!targetGoalPosRef.current && targetDistRef.current === null) {
      const dist = aspect < 0.78 ? 7.6 : isCompact ? 7.05 : aspect > 1.75 ? 6.1 : 6.45;
      const dir = camera.position.clone().sub(DEFAULT_TARGET).normalize();
      if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
      camera.position.copy(DEFAULT_TARGET).addScaledVector(dir, dist);
    }
  }, [size.width, size.height, camera]);

  useEffect(() => {
    apiRef.current = {
      zoomBy(delta: number) {
        const controls = controlsRef.current;
        if (!controls) return;
        const currDist = camera.position.distanceTo(controls.target);
        const base = targetDistRef.current ?? currDist;
        targetDistRef.current = THREE.MathUtils.clamp(base + delta, MIN_DIST, MAX_DIST);
        targetGoalPosRef.current = null;
      },
      resetView() {
        const aspect = size.width / Math.max(size.height, 1);
        const compactDist = aspect < 0.78 ? 7.6 : size.width < 520 ? 7.05 : 6.45;
        targetGoalPosRef.current = ANGLE_PRESETS.front
          .clone()
          .normalize()
          .multiplyScalar(compactDist);
        targetDistRef.current = null;
      },
      setAngle(angle: CameraAnglePreset) {
        targetGoalPosRef.current = ANGLE_PRESETS[angle].clone();
        targetDistRef.current = null;
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [camera, size.width, apiRef]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const controls = controlsRef.current;
    if (!controls) return;

    if (targetGoalPosRef.current) {
      camera.position.lerp(targetGoalPosRef.current, dt * 6);
      controls.target.lerp(DEFAULT_TARGET, dt * 6);
      controls.update();
      if (camera.position.distanceTo(targetGoalPosRef.current) < 0.02) {
        camera.position.copy(targetGoalPosRef.current);
        controls.target.copy(DEFAULT_TARGET);
        targetGoalPosRef.current = null;
      }
      return;
    }

    if (targetDistRef.current !== null) {
      const offset = camera.position.clone().sub(controls.target);
      const currDist = offset.length();
      const nextDist = THREE.MathUtils.lerp(currDist, targetDistRef.current, dt * 8);
      offset.setLength(nextDist);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      if (Math.abs(currDist - targetDistRef.current) < 0.015) {
        targetDistRef.current = null;
      }
    }
  });

  const handleLocalMist = useCallback(
    (origin: THREE.Vector3, direction: THREE.Vector3) => {
      mistRef.current?.emit(origin, direction);
    },
    [],
  );

  const handleHover = useCallback(
    (val: boolean) => {
      setHovered(val);
      onHoverChange(val);
    },
    [onHoverChange],
  );

  return (
    <>
      <EnvironmentLighting
        mode={lightingMode}
        hovered={hovered}
        sprayPulseKey={sprayKey}
        reducedMotion={reducedMotion}
      />

      {showDust && <GoldenDust reducedMotion={reducedMotion} count={isMobile ? 42 : 95} />}

      <ModelErrorBoundary productId={`${product.id}-v${product.modelVersion ?? 1}`} onError={onModelError}>
        <Suspense fallback={<SuspenseLoadingSignal onLoadingChange={onLoadingChange} />}>
          <PerfumeModel
            key={`${product.id}-v${product.modelVersion ?? 1}-${product.modelType ?? "GLB"}`}
            product={product}
            sprayKey={sprayKey}
            capRemoved={capRemoved}
            isSwinging={isSwinging}
            reducedMotion={reducedMotion}
            interactive
            defaultYaw={-0.38}
            onRequestInteract={onSpray}
            onHoverChange={handleHover}
            onLocalMistEmit={handleLocalMist}
          />
        </Suspense>
      </ModelErrorBoundary>

      <PerfumeMistShader ref={mistRef} reducedMotion={reducedMotion} />

      <OrbitControls
        ref={controlsRef}
        target={[DEFAULT_TARGET.x, DEFAULT_TARGET.y, DEFAULT_TARGET.z]}
        enablePan={false}
        enableZoom={false}
        enableDamping
        dampingFactor={0.055}
        rotateSpeed={0.7}
        autoRotate={autoRotate && !reducedMotion}
        autoRotateSpeed={1.25}
        minPolarAngle={0.08}
        maxPolarAngle={Math.PI - 0.12}
        onStart={() => {
          targetGoalPosRef.current = null;
          targetDistRef.current = null;
        }}
      />
    </>
  );
}

export const PerfumeViewer = forwardRef<PerfumeViewerHandle, PerfumeViewerProps>(
  function PerfumeViewer(
    {
      product,
      sprayKey,
      capRemoved = false,
      isSwinging = false,
      lightingMode = "atelier",
      autoRotate = false,
      showDust = true,
      className,
      onSpray,
    },
    ref,
  ) {
    const [reducedMotion, setReducedMotion] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [inView, setInView] = useState(true);
    const [contextLost, setContextLost] = useState(false);
    const [isHovering, setIsHovering] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [isModelLoading, setIsModelLoading] = useState(false);
    const [hasModelError, setHasModelError] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const apiRef = useRef<PerfumeViewerHandle | null>(null);
    const contextCleanupRef = useRef<(() => void) | null>(null);

    useEffect(() => {
      setHasModelError(false);
    }, [product.id]);

    useEffect(() => {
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

    useEffect(() => {
      const el = containerRef.current;
      if (!el || typeof IntersectionObserver === "undefined") return;
      const io = new IntersectionObserver(
        (entries) => {
          setInView(entries[0]?.isIntersecting ?? true);
        },
        { rootMargin: "160px" },
      );
      io.observe(el);
      return () => io.disconnect();
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        zoomBy(delta: number) {
          apiRef.current?.zoomBy(delta);
        },
        resetView() {
          apiRef.current?.resetView();
        },
        setAngle(angle: CameraAnglePreset) {
          apiRef.current?.setAngle(angle);
        },
      }),
      [],
    );

    const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        event.preventDefault();
        apiRef.current?.zoomBy(event.deltaY > 0 ? 0.55 : -0.55);
      }
    };

    const handleModelError = useCallback(() => {
      setIsModelLoading(false);
      setHasModelError(true);
    }, []);

    const cursor = isDragging ? "grabbing" : isHovering ? "pointer" : "grab";
    const imageFallbackSrc = resolveAssetUrl(product.images?.main || product.imagePath);
    const isImageOnlyMode = product.modelType === "IMAGE";

    if (isImageOnlyMode || (hasModelError && imageFallbackSrc)) {
      return (
        <div
          className={className}
          style={{
            position: "relative",
            display: "grid",
            placeItems: "center",
            padding: "24px",
            background: "radial-gradient(circle at 50% 45%, rgba(207,166,96,0.12), rgba(7,6,5,0.94))",
          }}
        >
          {imageFallbackSrc ? (
            <img
              src={imageFallbackSrc}
              alt={`${product.brand} ${product.name}`}
              style={{
                maxWidth: "78%",
                maxHeight: "78%",
                objectFit: "contain",
                filter: "drop-shadow(0 28px 42px rgba(0, 0, 0, 0.72))",
              }}
            />
          ) : (
            <span style={{ color: "#b79966", fontSize: "13px", letterSpacing: "0.08em" }}>
              {product.brand} · {product.name} (Image mode)
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        ref={containerRef}
        className={className}
        style={{ cursor, position: "relative" }}
        aria-label={`Interactive 3D model of ${product.brand} ${product.name}`}
        onPointerDown={() => setIsDragging(true)}
        onPointerUp={() => setIsDragging(false)}
        onPointerCancel={() => setIsDragging(false)}
        onPointerLeave={() => {
          setIsDragging(false);
          setIsHovering(false);
        }}
        onWheel={handleWheel}
      >
        <Canvas
          dpr={isMobile ? [1, 1.35] : [1, 2]}
          frameloop={inView ? "always" : "never"}
          camera={{ position: [0, 0.28, 6.45], fov: 34, near: 0.1, far: 45 }}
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
          <ViewerContent
            product={product}
            sprayKey={sprayKey}
            capRemoved={capRemoved}
            isSwinging={isSwinging}
            lightingMode={lightingMode}
            autoRotate={autoRotate}
            showDust={showDust}
            reducedMotion={reducedMotion}
            isMobile={isMobile}
            onSpray={onSpray}
            onHoverChange={setIsHovering}
            onLoadingChange={setIsModelLoading}
            onModelError={handleModelError}
            apiRef={apiRef}
          />
        </Canvas>

        {contextLost && (
          <div
            role="status"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              pointerEvents: "none",
              color: "#cbb07a",
              fontFamily: '"Italiana", Georgia, serif',
              fontSize: "14px",
              letterSpacing: "0.06em",
              background: "rgba(10, 9, 8, 0.68)",
            }}
          >
            Restoring 3D studio...
          </div>
        )}

        {isModelLoading && !hasModelError && (
          <div
            aria-live="polite"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              pointerEvents: "none",
              color: "#cbb07a",
              fontFamily: '"Italiana", Georgia, serif',
              fontSize: "15px",
              letterSpacing: "0.08em",
              opacity: 0.85,
            }}
          >
            Preparing flacon...
          </div>
        )}

        {hasModelError && (
          <div
            role="status"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              pointerEvents: "none",
              color: "#b79966",
              fontSize: "12px",
              letterSpacing: "0.06em",
            }}
          >
            Unable to load 3D model
          </div>
        )}
      </div>
    );
  },
);
