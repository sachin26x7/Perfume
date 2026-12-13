"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Float, RoundedBox } from "@react-three/drei";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { createLuxuryLabelTextures } from "./LuxuryLabelTexture";

export interface SprayEmission {
  origin: THREE.Vector3;
  direction: THREE.Vector3;
}

export interface PerfumeBottleProps {
  brandName?: string;
  fragranceName?: string;
  concentration?: string;
  volumeText?: string;
  liquidColor?: string;
  sprayTrigger: number;
  reducedMotion: boolean;
  onRequestSpray: () => void;
  onEmitMist: (emission: SprayEmission) => void;
  onHoverChange?: (hovered: boolean) => void;
}

const LIQUID_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalWorld;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const LIQUID_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uDeepColor;
  uniform vec3 uBrightColor;
  uniform vec3 uRimColor;
  uniform float uTime;
  uniform float uPulse;

  varying vec3 vWorldPos;
  varying vec3 vNormalWorld;
  varying vec3 vLocalPos;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 normal = normalize(vNormalWorld);

    float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 2.3);
    float heightFactor = smoothstep(-0.56, 0.54, vLocalPos.y);

    // Rich cognac-to-gold vertical depth + warm center glow
    vec3 baseColor = mix(uDeepColor, uBrightColor, heightFactor * 0.72 + 0.16);

    // Backlight / studio rim transmission illusion
    vec3 studioKey = normalize(vec3(-0.6, 0.7, 0.4));
    vec3 studioRim = normalize(vec3(0.75, 0.25, -0.6));
    float backScatter = pow(max(dot(-viewDir, studioRim), 0.0), 2.0) * 0.55;
    float topHighlight = pow(max(dot(normal, studioKey), 0.0), 6.0) * 0.25;

    // Subtle internal caustic shimmer
    float shimmer = sin(vLocalPos.x * 7.0 + uTime * 0.7) * cos(vLocalPos.y * 5.0 - uTime * 0.5) * 0.035;

    // Subtle ghosted dip-tube silhouette inside the golden liquid
    float tubeDist = length(vLocalPos.xz - vec2(0.035 * smoothstep(0.5, -0.55, vLocalPos.y), 0.01));
    float tubeShadow = smoothstep(0.012, 0.036, tubeDist);
    baseColor *= mix(0.76, 1.0, tubeShadow);

    vec3 color = baseColor + uRimColor * (fresnel * 0.68 + backScatter + topHighlight + uPulse * 0.18 + shimmer);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export function PerfumeBottle({
  brandName = "MAISON",
  fragranceName = "AMBRE",
  concentration = "EAU DE PARFUM",
  volumeText = "50 ML · 1.7 FL. OZ.",
  liquidColor = "#cf8226",
  sprayTrigger,
  reducedMotion,
  onRequestSpray,
  onEmitMist,
  onHoverChange,
}: PerfumeBottleProps) {
  const entranceGroupRef = useRef<THREE.Group>(null);
  const bottleGroupRef = useRef<THREE.Group>(null);
  const atomizerRef = useRef<THREE.Group>(null);
  const nozzleTipRef = useRef<THREE.Object3D>(null);
  const [hovered, setHovered] = useState(false);

  const labelTextures = useMemo(
    () =>
      createLuxuryLabelTextures({
        brandName,
        fragranceName,
        concentration,
        volumeText,
      }),
    [brandName, fragranceName, concentration, volumeText],
  );

  useEffect(() => {
    let active = true;
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => {
        if (active) {
          labelTextures.redraw();
        }
      });
    }
    return () => {
      active = false;
      labelTextures.dispose();
    };
  }, [labelTextures]);

  // Curved glass dip tube inside bottle
  const dipTubeGeometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.84, 0),
      new THREE.Vector3(0.01, 0.42, 0.005),
      new THREE.Vector3(0.035, -0.15, 0.012),
      new THREE.Vector3(0.08, -0.66, 0.025),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.015, 12, false);
  }, []);

  useEffect(() => {
    return () => {
      dipTubeGeometry.dispose();
    };
  }, [dipTubeGeometry]);

  // Custom liquid shader material
  const liquidMaterial = useMemo(() => {
    const bright = new THREE.Color(liquidColor);
    const deep = bright.clone().multiplyScalar(0.36);
    const rim = new THREE.Color("#f7cb7c");

    return new THREE.ShaderMaterial({
      vertexShader: LIQUID_VERTEX_SHADER,
      fragmentShader: LIQUID_FRAGMENT_SHADER,
      uniforms: {
        uDeepColor: { value: deep },
        uBrightColor: { value: bright },
        uRimColor: { value: rim },
        uTime: { value: 0 },
        uPulse: { value: 0 },
      },
    });
  }, [liquidColor]);

  useEffect(() => {
    return () => {
      liquidMaterial.dispose();
    };
  }, [liquidMaterial]);

  // Smooth entrance animation
  useEffect(() => {
    const group = entranceGroupRef.current;
    if (!group) return;

    if (reducedMotion) {
      group.scale.set(1, 1, 1);
      group.position.y = 0;
      return;
    }

    const tl = gsap.timeline();
    tl.fromTo(
      group.scale,
      { x: 0.86, y: 0.86, z: 0.86 },
      { x: 1, y: 1, z: 1, duration: 1.5, ease: "power3.out" },
      0,
    );
    tl.fromTo(
      group.position,
      { y: -0.22 },
      { y: 0, duration: 1.5, ease: "power3.out" },
      0,
    );

    return () => {
      tl.kill();
    };
  }, [reducedMotion]);

  // Physical atomizer press + mist emission trigger
  useEffect(() => {
    if (sprayTrigger === 0) return;

    const atomizer = atomizerRef.current;
    const bottle = bottleGroupRef.current;
    const emitNow = () => {
      if (!nozzleTipRef.current) return;
      nozzleTipRef.current.updateWorldMatrix(true, false);
      const origin = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      nozzleTipRef.current.getWorldPosition(origin);
      nozzleTipRef.current.getWorldQuaternion(quat);
      const direction = new THREE.Vector3(0, 0.04, 1).applyQuaternion(quat).normalize();
      onEmitMist({ origin, direction });
    };

    if (reducedMotion || !atomizer) {
      emitNow();
      return;
    }

    const tl = gsap.timeline();
    tl.to(atomizer.position, {
      y: 1.008,
      duration: 0.085,
      ease: "power2.out",
      onComplete: emitNow,
    });
    tl.to(atomizer.position, {
      y: 1.07,
      duration: 0.25,
      delay: 0.06,
      ease: "power3.out",
    });

    // Subtle physical recoil on the bottle & liquid pulse
    if (bottle) {
      gsap.fromTo(
        bottle.rotation,
        { x: 0 },
        {
          x: -0.028,
          duration: 0.09,
          yoyo: true,
          repeat: 1,
          ease: "power2.out",
          overwrite: "auto",
          onComplete: () => {
            if (bottleGroupRef.current) bottleGroupRef.current.rotation.x = 0;
          },
        },
      );
    }

    gsap.fromTo(
      liquidMaterial.uniforms.uPulse,
      { value: 0 },
      { value: 1, duration: 0.16, yoyo: true, repeat: 1, ease: "power2.out" },
    );

    return () => {
      tl.kill();
    };
  }, [sprayTrigger, reducedMotion, liquidMaterial, onEmitMist]);

  useFrame(({ clock }) => {
    const elapsed = clock.getElapsedTime();
    liquidMaterial.uniforms.uTime.value = elapsed;

    if (bottleGroupRef.current && !reducedMotion) {
      // Gentle studio idle sway around default 3/4 pose (-0.42 rad shows front + right bevel + spray arc)
      bottleGroupRef.current.rotation.y = -0.42 + Math.sin(elapsed * 0.35) * 0.065;
    }
  });

  useEffect(() => {
    onHoverChange?.(hovered);
  }, [hovered, onHoverChange]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    // Ignore drag releases when user rotates the bottle
    if (event.delta > 6) return;
    onRequestSpray();
  };

  const goldColor = hovered ? "#e4c280" : "#d4b06b";

  return (
    <group ref={entranceGroupRef}>
      <Float
        speed={reducedMotion ? 0 : 1.15}
        rotationIntensity={reducedMotion ? 0 : 0.025}
        floatIntensity={reducedMotion ? 0 : 0.12}
        floatingRange={[-0.03, 0.04]}
      >
        <group
          ref={bottleGroupRef}
          rotation={[0, -0.42, 0]}
          onClick={handleClick}
          onPointerOver={(event) => {
            event.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={(event) => {
            event.stopPropagation();
            setHovered(false);
          }}
        >
          {/* Crystal-clear glass flacon outer body */}
          <RoundedBox
            args={[1.2, 1.76, 0.72]}
            radius={0.12}
            smoothness={8}
            position={[0, -0.06, 0]}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial
              color="#fcf9f3"
              metalness={0}
              roughness={0.025}
              transmission={0.96}
              thickness={0.75}
              ior={1.52}
              attenuationColor="#f2e2c4"
              attenuationDistance={2.8}
              clearcoat={1}
              clearcoatRoughness={0.02}
              envMapIntensity={hovered ? 2.1 : 1.8}
              reflectivity={1}
            />
          </RoundedBox>

          {/* Subtle warm golden caustic rim where liquid meets the heavy crystal glass base */}
          <RoundedBox
            args={[0.93, 0.022, 0.48]}
            radius={0.01}
            smoothness={4}
            position={[0, -0.68, 0]}
          >
            <meshStandardMaterial
              color="#e4a448"
              roughness={0.14}
              metalness={0.22}
              emissive="#783f08"
              emissiveIntensity={0.38}
            />
          </RoundedBox>

          {/* Golden-amber perfume liquid inside thick glass walls */}
          <RoundedBox
            args={[0.95, 1.14, 0.5]}
            radius={0.075}
            smoothness={6}
            position={[0, -0.1, 0]}
            material={liquidMaterial}
          />

          {/* Liquid meniscus rim highlight */}
          <RoundedBox
            args={[0.92, 0.018, 0.47]}
            radius={0.009}
            smoothness={4}
            position={[0, 0.472, 0]}
          >
            <meshStandardMaterial
              color="#f0b65a"
              roughness={0.12}
              metalness={0.25}
              emissive="#8a4c11"
              emissiveIntensity={0.45}
            />
          </RoundedBox>

          {/* Curved glass/silver dip tube inside headspace & liquid */}
          <mesh geometry={dipTubeGeometry}>
            <meshStandardMaterial
              color="#efe6d6"
              metalness={0.45}
              roughness={0.16}
              envMapIntensity={1.5}
            />
          </mesh>

          {/* Glass bottle neck ring beneath gold collar */}
          <mesh position={[0, 0.81, 0]} castShadow>
            <cylinderGeometry args={[0.255, 0.285, 0.09, 48]} />
            <meshPhysicalMaterial
              color="#faf4e8"
              roughness={0.04}
              transmission={0.92}
              thickness={0.35}
              ior={1.52}
              clearcoat={1}
              envMapIntensity={1.8}
            />
          </mesh>

          {/* Metallic gold stepped collar */}
          <group position={[0, 0.89, 0]}>
            {/* Base collar flange */}
            <mesh position={[0, -0.045, 0]} castShadow>
              <cylinderGeometry args={[0.23, 0.255, 0.05, 48]} />
              <meshStandardMaterial
                color={goldColor}
                metalness={0.94}
                roughness={0.18}
                envMapIntensity={1.6}
              />
            </mesh>
            {/* Main crimped gold sleeve */}
            <mesh position={[0, 0.025, 0]} castShadow>
              <cylinderGeometry args={[0.205, 0.215, 0.12, 48]} />
              <meshStandardMaterial
                color={goldColor}
                metalness={0.95}
                roughness={0.16}
                envMapIntensity={1.7}
              />
            </mesh>
            {/* Upper collar chamfer ring */}
            <mesh position={[0, 0.09, 0]} castShadow>
              <cylinderGeometry args={[0.185, 0.205, 0.022, 48]} />
              <meshStandardMaterial
                color="#e5c787"
                metalness={0.96}
                roughness={0.14}
                envMapIntensity={1.8}
              />
            </mesh>
          </group>

          {/* Physical moving atomizer button & front micro-orifice nozzle */}
          <group ref={atomizerRef} position={[0, 1.07, 0]}>
            {/* Main cylindrical actuator body */}
            <mesh castShadow>
              <cylinderGeometry args={[0.168, 0.172, 0.21, 48]} />
              <meshStandardMaterial
                color={goldColor}
                metalness={0.94}
                roughness={0.2}
                envMapIntensity={1.65}
              />
            </mesh>
            {/* Top beveled actuator rim */}
            <mesh position={[0, 0.11, 0]} castShadow>
              <cylinderGeometry args={[0.15, 0.168, 0.02, 48]} />
              <meshStandardMaterial
                color="#ebd094"
                metalness={0.96}
                roughness={0.14}
                envMapIntensity={1.8}
              />
            </mesh>
            {/* Recessed brushed-gold finger press disc */}
            <mesh position={[0, 0.121, 0]}>
              <cylinderGeometry args={[0.132, 0.132, 0.006, 48]} />
              <meshStandardMaterial
                color="#c79e57"
                metalness={0.88}
                roughness={0.32}
                envMapIntensity={1.3}
              />
            </mesh>

            {/* Front-facing nozzle bezel (+Z) */}
            <mesh position={[0, 0.01, 0.165]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.044, 0.044, 0.022, 32]} />
              <meshStandardMaterial
                color="#e9cc8e"
                metalness={0.96}
                roughness={0.15}
                envMapIntensity={1.8}
              />
            </mesh>
            {/* Recessed dark micro-orifice insert */}
            <mesh position={[0, 0.01, 0.174]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.02, 0.02, 0.01, 24]} />
              <meshStandardMaterial color="#1a140d" metalness={0.5} roughness={0.4} />
            </mesh>
            {/* Exact 3D world emission anchor at the nozzle mouth */}
            <object3D ref={nozzleTipRef} position={[0, 0.01, 0.184]} />
          </group>

          {/* Gold backing plate for label */}
          <mesh position={[0, -0.06, 0.359]}>
            <boxGeometry args={[0.816, 0.716, 0.006]} />
            <meshStandardMaterial
              color="#cfa963"
              metalness={0.92}
              roughness={0.22}
              envMapIntensity={1.4}
            />
          </mesh>

          {/* Matte textured front label with metallic gold foil maps */}
          <mesh position={[0, -0.06, 0.364]} castShadow>
            <planeGeometry args={[0.8, 0.7]} />
            <meshStandardMaterial
              map={labelTextures.colorMap}
              metalnessMap={labelTextures.metalnessMap}
              roughnessMap={labelTextures.roughnessMap}
              bumpMap={labelTextures.bumpMap}
              bumpScale={0.004}
              metalness={0.88}
              roughness={0.85}
              envMapIntensity={1.35}
            />
          </mesh>
        </group>
      </Float>

      {/* Luxury Obsidian & Brushed-Gold Perfume Cap resting beside the bottle */}
      <group position={[1.08, -0.71, -0.18]} rotation={[0, -0.58, 0]}>
        {/* Lower brushed-gold magnetic cap band */}
        <mesh position={[0, -0.205, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.255, 0.258, 0.085, 48]} />
          <meshStandardMaterial
            color="#d4b06b"
            metalness={0.95}
            roughness={0.18}
            envMapIntensity={1.65}
          />
        </mesh>
        {/* Heavy dark espresso-obsidian lacquered cap body */}
        <RoundedBox
          args={[0.52, 0.44, 0.52]}
          radius={0.08}
          smoothness={6}
          position={[0, 0.05, 0]}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial
            color="#16120e"
            metalness={0.18}
            roughness={0.14}
            clearcoat={1}
            clearcoatRoughness={0.06}
            envMapIntensity={1.55}
          />
        </RoundedBox>
        {/* Top inlaid gold crown medallion */}
        <mesh position={[0, 0.271, 0]}>
          <cylinderGeometry args={[0.14, 0.14, 0.006, 40]} />
          <meshStandardMaterial
            color="#d8b572"
            metalness={0.96}
            roughness={0.16}
            envMapIntensity={1.8}
          />
        </mesh>
      </group>
    </group>
  );
}
