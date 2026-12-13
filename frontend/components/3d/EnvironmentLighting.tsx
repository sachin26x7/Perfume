"use client";

import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";

export type StudioLightingMode = "atelier" | "obsidian" | "crystal";

interface EnvironmentLightingProps {
  mode?: StudioLightingMode;
  hovered?: boolean;
  sprayPulseKey?: number;
  reducedMotion?: boolean;
  compact?: boolean;
}

const MODE_CONFIG: Record<
  StudioLightingMode,
  {
    ambient: number;
    keyColor: string;
    keyIntensity: number;
    rimColor: string;
    rimIntensity: number;
    softboxPrimary: string;
    softboxRim: string;
    bgColor: string;
  }
> = {
  atelier: {
    ambient: 0.45,
    keyColor: "#fff0d6",
    keyIntensity: 62,
    rimColor: "#dba04a",
    rimIntensity: 22,
    softboxPrimary: "#fff5e2",
    softboxRim: "#e8b86b",
    bgColor: "#0c0a08",
  },
  obsidian: {
    ambient: 0.28,
    keyColor: "#f7e7cf",
    keyIntensity: 74,
    rimColor: "#c88a36",
    rimIntensity: 32,
    softboxPrimary: "#fff2dc",
    softboxRim: "#f0b45b",
    bgColor: "#050505",
  },
  crystal: {
    ambient: 0.72,
    keyColor: "#ffffff",
    keyIntensity: 56,
    rimColor: "#d9e6f7",
    rimIntensity: 20,
    softboxPrimary: "#ffffff",
    softboxRim: "#e5eef9",
    bgColor: "#14161a",
  },
};

export function EnvironmentLighting({
  mode = "atelier",
  hovered = false,
  sprayPulseKey = 0,
  reducedMotion = false,
  compact = false,
}: EnvironmentLightingProps) {
  const rimLightRef = useRef<THREE.PointLight>(null);
  const pulseRef = useRef(0);
  const cfg = MODE_CONFIG[mode];

  useEffect(() => {
    if (sprayPulseKey > 0) pulseRef.current = 1;
  }, [sprayPulseKey]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    pulseRef.current = Math.max(0, pulseRef.current - dt * 1.4);
    if (rimLightRef.current) {
      const target = (hovered ? cfg.rimIntensity * 1.35 : cfg.rimIntensity) + pulseRef.current * 14;
      rimLightRef.current.intensity = THREE.MathUtils.lerp(
        rimLightRef.current.intensity,
        target,
        dt * 6,
      );
    }
  });

  return (
    <>
      <ambientLight intensity={cfg.ambient} color="#f3eadb" />

      <spotLight
        position={[-3.4, 5.4, 4.8]}
        angle={0.44}
        penumbra={0.82}
        intensity={cfg.keyIntensity}
        color={cfg.keyColor}
        castShadow={!compact}
        shadow-mapSize-width={compact ? 512 : 1024}
        shadow-mapSize-height={compact ? 512 : 1024}
        shadow-bias={-0.0005}
      />

      <pointLight
        ref={rimLightRef}
        position={[3.0, 0.8, -2.5]}
        intensity={cfg.rimIntensity}
        color={cfg.rimColor}
        distance={14}
      />

      <pointLight
        position={[-2.5, -1.4, 2.1]}
        intensity={8}
        color="#a87c45"
        distance={10}
      />

      {!compact && (
        <ContactShadows
          position={[0.1, -0.96, 0]}
          opacity={0.58}
          scale={7.0}
          blur={2.4}
          far={2.6}
          resolution={256}
          color="#040302"
          frames={reducedMotion ? 1 : 2}
        />
      )}

      <Environment resolution={compact ? 128 : 256} frames={1}>
        <color attach="background" args={[cfg.bgColor]} />
        <Lightformer
          form="rect"
          intensity={3.2}
          color={cfg.softboxPrimary}
          scale={[0.95, 6.4, 1]}
          position={[-4.2, 0.5, 2.4]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.9}
          color={cfg.softboxRim}
          scale={[1.4, 5.6, 1]}
          position={[4.1, 0.8, -1.9]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.9}
          color="#fff8ec"
          scale={[5, 5, 1]}
          position={[0, 4.9, 0.6]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="ring"
          intensity={0.9}
          color="#f3e0c2"
          scale={[2.8, 2.8, 1]}
          position={[0.5, 0.4, 4.8]}
          target={[0, 0, 0]}
        />
      </Environment>
    </>
  );
}
