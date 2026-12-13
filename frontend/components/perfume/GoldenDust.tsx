"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

interface GoldenDustProps {
  reducedMotion: boolean;
  count?: number;
}

const DUST_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float motion = 1.0 - uReducedMotion;
    pos.y += sin(uTime * aSpeed + aPhase) * 0.24 * motion;
    pos.x += cos(uTime * (aSpeed * 0.7) + aPhase * 1.4) * 0.18 * motion;
    pos.z += sin(uTime * (aSpeed * 0.5) + aPhase * 0.8) * 0.14 * motion;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aScale * (120.0 / max(-mvPosition.z, 1.0)) * uPixelRatio, 1.0, 18.0 * uPixelRatio);

    vAlpha = 0.22 + 0.28 * (0.5 + 0.5 * sin(uTime * 1.3 + aPhase * 3.0));
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float glow = exp(-d * d * 5.2);
    vec3 gold = vec3(0.92, 0.77, 0.48);
    gl_FragColor = vec4(gold, glow * vAlpha);
  }
`;

export function GoldenDust({ reducedMotion, count = 110 }: GoldenDustProps) {
  const { gl } = useThree();

  const { geometry, material } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * 5.8;
      positions[i3 + 1] = (Math.random() - 0.5) * 3.8;
      positions[i3 + 2] = (Math.random() - 0.5) * 3.4 - 0.4;
      scales[i] = 0.04 + Math.random() * 0.08;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = 0.22 + Math.random() * 0.38;
    }

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
      },
    });

    return { geometry: geo, material: mat };
  }, [count, gl]);

  useEffect(() => {
    material.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
  }, [reducedMotion, material]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.getElapsedTime();
  });

  return <points geometry={geometry} material={material} />;
}
