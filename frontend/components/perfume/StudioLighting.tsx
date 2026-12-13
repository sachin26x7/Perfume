"use client";

import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";

interface StudioLightingProps {
  hovered: boolean;
  sprayPulseKey: number;
  reducedMotion: boolean;
}

export function StudioLighting({
  hovered,
  sprayPulseKey,
  reducedMotion,
}: StudioLightingProps) {
  const rimLightRef = useRef<THREE.PointLight>(null);
  const mistLightRef = useRef<THREE.PointLight>(null);
  const pulseRef = useRef(0);

  useEffect(() => {
    if (sprayPulseKey > 0) {
      pulseRef.current = 1;
    }
  }, [sprayPulseKey]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    pulseRef.current = Math.max(0, pulseRef.current - dt * 1.4);

    if (rimLightRef.current) {
      const targetIntensity = (hovered ? 26 : 19) + pulseRef.current * 14;
      rimLightRef.current.intensity = THREE.MathUtils.lerp(
        rimLightRef.current.intensity,
        targetIntensity,
        dt * 6,
      );
    }

    if (mistLightRef.current) {
      mistLightRef.current.intensity = THREE.MathUtils.lerp(
        mistLightRef.current.intensity,
        pulseRef.current * 16,
        dt * 8,
      );
    }
  });

  return (
    <>
      <ambientLight intensity={0.42} color="#efe4d2" />

      {/* Main studio key spotlight */}
      <spotLight
        position={[-3.4, 5.2, 4.6]}
        angle={0.42}
        penumbra={0.8}
        intensity={64}
        color="#fff0d4"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0005}
      />

      {/* Warm golden rim light for glass edges & liquid backlight */}
      <pointLight
        ref={rimLightRef}
        position={[2.8, 0.6, -2.4]}
        intensity={19}
        color="#d99a42"
        distance={12}
      />

      {/* Subtle warm bounce illuminating the thick crystal base */}
      <pointLight position={[-2.6, -1.3, 1.8]} intensity={7.5} color="#a4743d" distance={10} />

      {/* Transient golden shimmer light when perfume mist emerges */}
      <pointLight
        ref={mistLightRef}
        position={[-0.6, 1.4, 1.6]}
        intensity={0}
        color="#ffe6b5"
        distance={6}
      />

      {/* Soft grounded studio shadow under bottle and resting cap */}
      <ContactShadows
        position={[0.18, -0.96, 0]}
        opacity={0.62}
        scale={7.2}
        blur={2.4}
        far={2.6}
        resolution={512}
        color="#050403"
        frames={reducedMotion ? 1 : Infinity}
      />

      {/* Local procedural studio HDRI softboxes (no external network dependency) */}
      <Environment resolution={256} frames={1}>
        <color attach="background" args={["#0b0907"]} />
        {/* Tall left vertical softbox for signature glass edge reflection */}
        <Lightformer
          form="rect"
          intensity={3.2}
          color="#fff4e0"
          scale={[0.9, 6.2, 1]}
          position={[-4.2, 0.5, 2.2]}
          target={[0, 0, 0]}
        />
        {/* Warm golden right-rear strip */}
        <Lightformer
          form="rect"
          intensity={2.8}
          color="#e8b86b"
          scale={[1.4, 5.5, 1]}
          position={[4.0, 0.8, -1.8]}
          target={[0, 0, 0]}
        />
        {/* Overhead soft diffuser for metallic gold collar & actuator */}
        <Lightformer
          form="rect"
          intensity={1.9}
          color="#fff7ea"
          scale={[5, 5, 1]}
          position={[0, 4.8, 0.6]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        {/* Subtle front fill */}
        <Lightformer
          form="ring"
          intensity={0.85}
          color="#f2dec0"
          scale={[2.6, 2.6, 1]}
          position={[0.6, 0.4, 4.8]}
          target={[0, 0, 0]}
        />
      </Environment>
    </>
  );
}
