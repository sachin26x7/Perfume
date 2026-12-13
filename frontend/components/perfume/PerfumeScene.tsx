"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  forwardRef,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { GoldenDust } from "./GoldenDust";
import { PerfumeBottle, type SprayEmission } from "./PerfumeBottle";
import { PerfumeMistShader, type PerfumeMistHandle } from "./PerfumeMistShader";
import { StudioLighting } from "./StudioLighting";

export interface PerfumeSceneHandle {
  zoomBy: (delta: number) => void;
  resetView: () => void;
}

export interface PerfumeSceneProps {
  brandName?: string;
  fragranceName?: string;
  concentration?: string;
  volumeText?: string;
  liquidColor?: string;
  sprayKey: number;
  onSpray: () => void;
  className?: string;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 0.24, 6.25);
const DEFAULT_TARGET = new THREE.Vector3(0.12, 0.05, 0);
const MIN_DISTANCE = 4.2;
const MAX_DISTANCE = 8.4;

interface SceneContentProps {
  brandName?: string;
  fragranceName?: string;
  concentration?: string;
  volumeText?: string;
  liquidColor?: string;
  sprayKey: number;
  reducedMotion: boolean;
  onSpray: () => void;
  onHoverChange: (hovered: boolean) => void;
  sceneApiRef: React.MutableRefObject<PerfumeSceneHandle | null>;
}

function SceneContent({
  brandName,
  fragranceName,
  concentration,
  volumeText,
  liquidColor,
  sprayKey,
  reducedMotion,
  onSpray,
  onHoverChange,
  sceneApiRef,
}: SceneContentProps) {
  const mistRef = useRef<PerfumeMistHandle>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const [hovered, setHovered] = useState(false);
  const targetDistanceRef = useRef<number | null>(null);
  const resetAnimRef = useRef(false);
  const { camera, size } = useThree();

  // Keep camera responsively framed on mobile vs desktop
  useEffect(() => {
    const isCompact = size.width < 520;
    const baseZ = isCompact ? 6.9 : 6.25;
    if (!resetAnimRef.current && targetDistanceRef.current === null) {
      const dir = camera.position.clone().sub(DEFAULT_TARGET).normalize();
      if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
      camera.position.copy(DEFAULT_TARGET).addScaledVector(dir, baseZ);
    }
  }, [size.width, camera]);

  useEffect(() => {
    sceneApiRef.current = {
      zoomBy(delta: number) {
        const controls = controlsRef.current;
        if (!controls) return;
        const currentDist = camera.position.distanceTo(controls.target);
        const baseTarget = targetDistanceRef.current ?? currentDist;
        targetDistanceRef.current = THREE.MathUtils.clamp(
          baseTarget + delta,
          MIN_DISTANCE,
          MAX_DISTANCE,
        );
        resetAnimRef.current = false;
      },
      resetView() {
        targetDistanceRef.current = null;
        resetAnimRef.current = true;
      },
    };
    return () => {
      sceneApiRef.current = null;
    };
  }, [camera, sceneApiRef]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const controls = controlsRef.current;
    if (!controls) return;

    if (resetAnimRef.current) {
      const compactZ = size.width < 520 ? 6.9 : DEFAULT_CAM_POS.z;
      const goalPos = new THREE.Vector3(DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, compactZ);
      camera.position.lerp(goalPos, dt * 6);
      controls.target.lerp(DEFAULT_TARGET, dt * 6);
      controls.update();
      if (camera.position.distanceTo(goalPos) < 0.015) {
        camera.position.copy(goalPos);
        controls.target.copy(DEFAULT_TARGET);
        resetAnimRef.current = false;
      }
      return;
    }

    if (targetDistanceRef.current !== null) {
      const offset = camera.position.clone().sub(controls.target);
      const currentDist = offset.length();
      const nextDist = THREE.MathUtils.lerp(currentDist, targetDistanceRef.current, dt * 8);
      offset.setLength(nextDist);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      if (Math.abs(currentDist - targetDistanceRef.current) < 0.01) {
        targetDistanceRef.current = null;
      }
    }
  });

  const handleEmitMist = useCallback((emission: SprayEmission) => {
    mistRef.current?.emit(emission.origin, emission.direction);
  }, []);

  const handleBottleHover = useCallback(
    (isHovered: boolean) => {
      setHovered(isHovered);
      onHoverChange(isHovered);
    },
    [onHoverChange],
  );

  return (
    <>
      <StudioLighting
        hovered={hovered}
        sprayPulseKey={sprayKey}
        reducedMotion={reducedMotion}
      />

      <GoldenDust reducedMotion={reducedMotion} count={110} />

      <PerfumeBottle
        brandName={brandName}
        fragranceName={fragranceName}
        concentration={concentration}
        volumeText={volumeText}
        liquidColor={liquidColor}
        sprayTrigger={sprayKey}
        reducedMotion={reducedMotion}
        onRequestSpray={onSpray}
        onEmitMist={handleEmitMist}
        onHoverChange={handleBottleHover}
      />

      <PerfumeMistShader ref={mistRef} reducedMotion={reducedMotion} />

      <OrbitControls
        ref={controlsRef}
        target={[DEFAULT_TARGET.x, DEFAULT_TARGET.y, DEFAULT_TARGET.z]}
        enablePan={false}
        enableZoom={false}
        enableDamping
        dampingFactor={0.055}
        rotateSpeed={0.68}
        minPolarAngle={Math.PI * 0.24}
        maxPolarAngle={Math.PI * 0.58}
        onStart={() => {
          resetAnimRef.current = false;
          targetDistanceRef.current = null;
        }}
      />
    </>
  );
}

export const PerfumeScene = forwardRef<PerfumeSceneHandle, PerfumeSceneProps>(
  function PerfumeScene(
    {
      brandName = "MAISON",
      fragranceName = "AMBRE",
      concentration = "EAU DE PARFUM",
      volumeText = "50 ML · 1.7 FL. OZ.",
      liquidColor = "#cf8226",
      sprayKey,
      onSpray,
      className,
    },
    ref,
  ) {
    const [reducedMotion, setReducedMotion] = useState(false);
    const [isHoveringBottle, setIsHoveringBottle] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [ready, setReady] = useState(false);
    const sceneApiRef = useRef<PerfumeSceneHandle | null>(null);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      setReducedMotion(mq.matches);
      const listener = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
      mq.addEventListener("change", listener);
      return () => mq.removeEventListener("change", listener);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        zoomBy(delta: number) {
          sceneApiRef.current?.zoomBy(delta);
        },
        resetView() {
          sceneApiRef.current?.resetView();
        },
      }),
      [],
    );

    const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
      // Allow Ctrl/Meta + wheel to zoom smoothly without hijacking page scroll
      if (event.ctrlKey || event.metaKey || event.altKey) {
        event.preventDefault();
        sceneApiRef.current?.zoomBy(event.deltaY > 0 ? 0.55 : -0.55);
      }
    };

    const cursorStyle = isDragging
      ? "grabbing"
      : isHoveringBottle
        ? "pointer"
        : "grab";

    return (
      <div
        className={className}
        style={{ cursor: cursorStyle }}
        aria-label={`Interactive 3D ${brandName} ${fragranceName} perfume bottle`}
        onPointerDown={() => setIsDragging(true)}
        onPointerUp={() => setIsDragging(false)}
        onPointerLeave={() => {
          setIsDragging(false);
          setIsHoveringBottle(false);
        }}
        onWheel={handleWheel}
      >
        {!ready && (
          <div className="scene-fallback" aria-hidden="true" />
        )}
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 0.24, 6.25], fov: 34, near: 0.1, far: 40 }}
          shadows
          gl={{
            alpha: true,
            antialias: true,
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onCreated={() => setReady(true)}
          fallback={
            <div
              className="scene-fallback"
              role="img"
              aria-label={`${brandName} ${fragranceName} perfume bottle`}
            />
          }
        >
          <Suspense fallback={null}>
            <SceneContent
              brandName={brandName}
              fragranceName={fragranceName}
              concentration={concentration}
              volumeText={volumeText}
              liquidColor={liquidColor}
              sprayKey={sprayKey}
              reducedMotion={reducedMotion}
              onSpray={onSpray}
              onHoverChange={setIsHoveringBottle}
              sceneApiRef={sceneApiRef}
            />
          </Suspense>
        </Canvas>
      </div>
    );
  },
);
