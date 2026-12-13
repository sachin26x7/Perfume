"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";

export interface PerfumeMistHandle {
  emit: (origin: THREE.Vector3, direction: THREE.Vector3) => void;
  clear: () => void;
}

interface PerfumeMistProps {
  reducedMotion: boolean;
}

const MAX_PARTICLES = 2550;
const BURST_COUNT = 850;

const MIST_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  attribute vec3 aOrigin;
  attribute vec3 aVelocity;
  attribute float aStartTime;
  attribute float aDuration;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aSeed;
  attribute float aKind;

  varying float vProgress;
  varying float vAlpha;
  varying float vSeed;
  varying float vKind;

  void main() {
    float age = uTime - aStartTime;
    if (aStartTime < 0.0 || age < 0.0 || age > aDuration) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vProgress = 1.0;
      vAlpha = 0.0;
      return;
    }

    float progress = clamp(age / aDuration, 0.0, 1.0);
    vProgress = progress;
    vAlpha = aAlpha;
    vSeed = aSeed;
    vKind = aKind;

    // Aerodynamic drag integral: p(t) = p0 + v0 * (1 - exp(-k*t)) / k
    float drag = mix(2.75, 2.1, aKind);
    float travelFactor = (1.0 - exp(-drag * age)) / drag;
    vec3 pos = aOrigin + aVelocity * travelFactor;

    // Subtle upward thermal lift + gentle curl dispersion as droplets slow down
    float airTime = smoothstep(0.06, 0.9, progress);
    float swirlAmp = mix(0.09, 0.16, aKind) * (1.0 - uReducedMotion * 0.7);
    pos.x += sin(age * 2.1 + aSeed * 31.4) * swirlAmp * airTime;
    pos.y += (cos(age * 1.7 + aSeed * 19.7) * swirlAmp * 0.65 + 0.06 * age) * airTime;
    pos.z += sin(age * 1.9 + aSeed * 43.1) * swirlAmp * airTime;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeGrowth = mix(0.65, 1.75, pow(progress, 0.55));
    float distAtten = 260.0 / max(-mvPosition.z, 0.6);
    gl_PointSize = clamp(aSize * sizeGrowth * distAtten * uPixelRatio, 1.5, 72.0 * uPixelRatio);
  }
`;

const MIST_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;

  varying float vProgress;
  varying float vAlpha;
  varying float vSeed;
  varying float vKind;

  void main() {
    if (vAlpha <= 0.001 || vProgress >= 1.0) discard;

    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv) * 2.0;
    if (dist > 1.0) discard;

    // Smooth rapid emergence followed by graceful exponential evaporation
    float birth = smoothstep(0.0, 0.055, vProgress);
    float fade = pow(1.0 - vProgress, 1.75);

    float radial;
    float twinkle = 1.0;

    if (vKind < 0.5) {
      // Micro-droplet: crisp specular core + fine delicate halo
      float core = exp(-dist * dist * 11.5);
      float halo = pow(1.0 - dist, 2.8) * 0.42;
      radial = core + halo;
      twinkle = 0.8 + 0.2 * sin(uTime * 12.0 + vSeed * 57.0);
    } else {
      // Sheer aerosol mist veil
      radial = exp(-dist * dist * 4.2) * pow(1.0 - dist, 1.2);
    }

    // Color transitions from sunlit champagne-ivory near nozzle to warm amber-gold mist
    vec3 ivoryMist = vec3(1.0, 0.96, 0.88);
    vec3 warmGold = vec3(0.89, 0.71, 0.42);
    vec3 color = mix(ivoryMist, warmGold, smoothstep(0.05, 0.72, vProgress) * (0.45 + 0.4 * vSeed));

    float alpha = radial * birth * fade * vAlpha * twinkle;
    if (alpha <= 0.002) discard;

    gl_FragColor = vec4(color, alpha);
  }
`;

export const PerfumeMistShader = forwardRef<PerfumeMistHandle, PerfumeMistProps>(
  function PerfumeMistShader({ reducedMotion }, ref) {
    const { gl } = useThree();
    const cursorRef = useRef(0);
    const timeRef = useRef(0);

    const { geometry, material } = useMemo(() => {
      const geo = new THREE.BufferGeometry();

      const positions = new Float32Array(MAX_PARTICLES * 3);
      const origins = new Float32Array(MAX_PARTICLES * 3);
      const velocities = new Float32Array(MAX_PARTICLES * 3);
      const startTimes = new Float32Array(MAX_PARTICLES).fill(-1);
      const durations = new Float32Array(MAX_PARTICLES).fill(1);
      const sizes = new Float32Array(MAX_PARTICLES);
      const alphas = new Float32Array(MAX_PARTICLES);
      const seeds = new Float32Array(MAX_PARTICLES);
      const kinds = new Float32Array(MAX_PARTICLES);

      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("aOrigin", new THREE.BufferAttribute(origins, 3));
      geo.setAttribute("aVelocity", new THREE.BufferAttribute(velocities, 3));
      geo.setAttribute("aStartTime", new THREE.BufferAttribute(startTimes, 1));
      geo.setAttribute("aDuration", new THREE.BufferAttribute(durations, 1));
      geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
      geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
      geo.setAttribute("aKind", new THREE.BufferAttribute(kinds, 1));

      // Keep wide bounding sphere so frustum culling never clips expanding mist
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 8);

      const mat = new THREE.ShaderMaterial({
        vertexShader: MIST_VERTEX_SHADER,
        fragmentShader: MIST_FRAGMENT_SHADER,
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
    }, [gl]);

    useEffect(() => {
      material.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
    }, [reducedMotion, material]);

    useEffect(() => {
      return () => {
        geometry.dispose();
        material.dispose();
      };
    }, [geometry, material]);

    useImperativeHandle(
      ref,
      () => ({
        emit(origin: THREE.Vector3, direction: THREE.Vector3) {
          const forward = direction.clone().normalize();
          const worldUp =
            Math.abs(forward.y) > 0.92
              ? new THREE.Vector3(1, 0, 0)
              : new THREE.Vector3(0, 1, 0);
          const right = new THREE.Vector3().crossVectors(worldUp, forward).normalize();
          const up = new THREE.Vector3().crossVectors(forward, right).normalize();

          const originAttr = geometry.getAttribute("aOrigin") as THREE.BufferAttribute;
          const velAttr = geometry.getAttribute("aVelocity") as THREE.BufferAttribute;
          const startAttr = geometry.getAttribute("aStartTime") as THREE.BufferAttribute;
          const durAttr = geometry.getAttribute("aDuration") as THREE.BufferAttribute;
          const sizeAttr = geometry.getAttribute("aSize") as THREE.BufferAttribute;
          const alphaAttr = geometry.getAttribute("aAlpha") as THREE.BufferAttribute;
          const seedAttr = geometry.getAttribute("aSeed") as THREE.BufferAttribute;
          const kindAttr = geometry.getAttribute("aKind") as THREE.BufferAttribute;

          const now = timeRef.current;
          const dirTemp = new THREE.Vector3();

          for (let i = 0; i < BURST_COUNT; i += 1) {
            const idx = (cursorRef.current + i) % MAX_PARTICLES;
            const i3 = idx * 3;
            const roleRand = Math.random();
            const isVeil = roleRand > 0.78;
            const isCore = roleRand < 0.3;

            // Cone distribution: concentrated core + soft wider dispersion
            const maxSpread = isCore ? 0.14 : isVeil ? 0.42 : 0.3;
            const coneAngle = Math.pow(Math.random(), 0.72) * maxSpread;
            const phi = Math.random() * Math.PI * 2;
            const sinCone = Math.sin(coneAngle);
            const cosCone = Math.cos(coneAngle);

            dirTemp
              .copy(forward)
              .multiplyScalar(cosCone)
              .addScaledVector(right, Math.cos(phi) * sinCone)
              .addScaledVector(up, Math.sin(phi) * sinCone)
              .normalize();

            const speed = isCore
              ? 2.8 + Math.random() * 1.5
              : isVeil
                ? 1.1 + Math.random() * 1.1
                : 1.7 + Math.random() * 1.4;

            // Slight nozzle jitter within the 0.02 orifice radius
            originAttr.array[i3] = origin.x + (Math.random() - 0.5) * 0.012;
            originAttr.array[i3 + 1] = origin.y + (Math.random() - 0.5) * 0.012;
            originAttr.array[i3 + 2] = origin.z + (Math.random() - 0.5) * 0.012;

            velAttr.array[i3] = dirTemp.x * speed;
            velAttr.array[i3 + 1] = dirTemp.y * speed;
            velAttr.array[i3 + 2] = dirTemp.z * speed;

            // Stagger emission over ~70ms to match physical spray pulse
            startAttr.array[idx] = now + Math.random() * 0.075;
            durAttr.array[idx] = reducedMotion
              ? 0.9 + Math.random() * 0.4
              : isVeil
                ? 2.4 + Math.random() * 0.9
                : 1.85 + Math.random() * 0.95;

            sizeAttr.array[idx] = isCore
              ? 0.075 + Math.random() * 0.055
              : isVeil
                ? 0.32 + Math.random() * 0.2
                : 0.11 + Math.random() * 0.09;

            alphaAttr.array[idx] = isCore
              ? 0.48 + Math.random() * 0.24
              : isVeil
                ? 0.065 + Math.random() * 0.055
                : 0.24 + Math.random() * 0.18;

            seedAttr.array[idx] = Math.random();
            kindAttr.array[idx] = isVeil ? 1.0 : 0.0;
          }

          cursorRef.current = (cursorRef.current + BURST_COUNT) % MAX_PARTICLES;

          originAttr.needsUpdate = true;
          velAttr.needsUpdate = true;
          startAttr.needsUpdate = true;
          durAttr.needsUpdate = true;
          sizeAttr.needsUpdate = true;
          alphaAttr.needsUpdate = true;
          seedAttr.needsUpdate = true;
          kindAttr.needsUpdate = true;
        },
        clear() {
          const startAttr = geometry.getAttribute("aStartTime") as THREE.BufferAttribute;
          (startAttr.array as Float32Array).fill(-1);
          startAttr.needsUpdate = true;
        },
      }),
      [geometry, reducedMotion],
    );

    useFrame((_, delta) => {
      timeRef.current += Math.min(delta, 0.05);
      material.uniforms.uTime.value = timeRef.current;
    });

    return <points geometry={geometry} material={material} frustumCulled={false} />;
  },
);
