"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useViewportSpray } from "@/components/spray/SprayProvider";
import type { PerfumeProduct } from "@/data/perfumes";
import { resolveAssetUrl } from "@/services/api";
import { createPerfumeLabelMaps } from "./LabelTextureFactory";
import { buildProceduralBottleGroup } from "./ProceduralBottleBuilder";
import { playSoftSpraySound } from "./sprayAudio";

export interface PerfumeModelProps {
  product: PerfumeProduct;
  sprayKey?: number;
  capRemoved?: boolean;
  isSwinging?: boolean;
  reducedMotion?: boolean;
  interactive?: boolean;
  defaultYaw?: number;
  scale?: number;
  onRequestInteract?: () => void;
  onHoverChange?: (hovered: boolean) => void;
  onLocalMistEmit?: (origin: THREE.Vector3, direction: THREE.Vector3) => void;
}

function buildEffectiveLabelTheme(product: PerfumeProduct) {
  if (product.modelType === "PROCEDURAL" && product.modelConfiguration) {
    return {
      ...product.labelTheme,
      title: (product.modelConfiguration.labelText || product.name).toUpperCase(),
      subtitle: (product.modelConfiguration.brandName || product.brand).toUpperCase(),
    };
  }
  return product.labelTheme;
}

function GlbBottleSource({
  product,
  url,
  sprayKey,
  capRemoved,
  isSwinging,
  reducedMotion,
  interactive,
  defaultYaw,
  scale,
  onRequestInteract,
  onHoverChange,
  onLocalMistEmit,
}: PerfumeModelProps & { url: string }) {
  const gltf = useGLTF(url);
  return (
    <PerfumeStageCore
      sourceGroup={gltf.scene}
      product={product}
      sprayKey={sprayKey}
      capRemoved={capRemoved}
      isSwinging={isSwinging}
      reducedMotion={reducedMotion}
      interactive={interactive}
      defaultYaw={defaultYaw}
      scale={scale}
      onRequestInteract={onRequestInteract}
      onHoverChange={onHoverChange}
      onLocalMistEmit={onLocalMistEmit}
    />
  );
}

function ProceduralBottleSource(props: PerfumeModelProps) {
  const proceduralScene = useMemo(
    () => buildProceduralBottleGroup(props.product),
    [props.product],
  );
  return <PerfumeStageCore sourceGroup={proceduralScene} {...props} />;
}

export function PerfumeModel(props: PerfumeModelProps) {
  const modelType = props.product.modelType || "GLB";
  const resolvedUrl = resolveAssetUrl(
    props.product.modelUrl || props.product.modelPath,
    props.product.modelVersion,
  );

  if (modelType === "PROCEDURAL" || !resolvedUrl) {
    return <ProceduralBottleSource {...props} />;
  }

  return <GlbBottleSource url={resolvedUrl} {...props} />;
}

function findObjectFuzzy(root: THREE.Object3D, candidates: (string | undefined)[]): THREE.Object3D | null {
  for (const name of candidates) {
    if (!name) continue;
    const exact = root.getObjectByName(name);
    if (exact) return exact;
  }
  return null;
}

function PerfumeStageCore({
  sourceGroup,
  product,
  sprayKey = 0,
  capRemoved = false,
  isSwinging = false,
  reducedMotion = false,
  interactive = true,
  defaultYaw = -0.38,
  scale = 1,
  onRequestInteract,
  onHoverChange,
  onLocalMistEmit,
}: PerfumeModelProps & { sourceGroup: THREE.Group }) {
  const { camera, gl } = useThree();
  const { emitViewportSpray } = useViewportSpray();

  const entranceRef = useRef<THREE.Group>(null);
  const bottleRootRef = useRef<THREE.Group>(null);
  const atomizerRef = useRef<THREE.Object3D | null>(null);
  const nozzleTipRef = useRef<THREE.Object3D | null>(null);
  const capRef = useRef<THREE.Object3D | null>(null);
  const baseAtomizerYRef = useRef<number>(1.0);
  const baseCapPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 1, 0));

  const animCfg = product.animationConfiguration;
  const supportsCap = animCfg?.supportsCapAnimation ?? product.hasRemovableCap;
  const supportsSpray = animCfg?.supportsSprayAnimation ?? true;

  const mistTintRef = useRef<string>(product.mistTint);
  mistTintRef.current = product.mistTint;

  const swingPhaseRef = useRef<number>(0);
  const swingWeightRef = useRef<number>(isSwinging ? 1 : 0);

  const effectiveTheme = useMemo(() => buildEffectiveLabelTheme(product), [product]);
  const labelMaps = useMemo(() => createPerfumeLabelMaps(effectiveTheme), [effectiveTheme]);

  const clonedScene = useMemo(() => {
    const clone = sourceGroup.clone(true);

    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;

      if (child.name === "label_surface") {
        const isMetallic =
          effectiveTheme.mode === "gold-plaque" ||
          effectiveTheme.mode === "silver-plaque" ||
          effectiveTheme.mode === "ingot-stamp";

        child.material = new THREE.MeshStandardMaterial({
          map: labelMaps.map,
          transparent: labelMaps.transparent,
          alphaTest: labelMaps.transparent ? 0.05 : 0,
          metalness: isMetallic ? 0.72 : 0.08,
          roughness: isMetallic ? 0.28 : 0.62,
          envMapIntensity: 1.3,
          depthWrite: !labelMaps.transparent,
        });
      } else if (child.material instanceof THREE.Material) {
        child.material = child.material.clone();
        if ("envMapIntensity" in child.material) {
          (child.material as THREE.MeshStandardMaterial).envMapIntensity = 1.65;
        }
      }
    });

    // Apply optional per-model initial orientation & normalized bounding fit for external GLBs
    if (animCfg?.initialPosition?.length === 3) {
      clone.position.set(animCfg.initialPosition[0], animCfg.initialPosition[1], animCfg.initialPosition[2]);
    }
    if (animCfg?.initialRotation?.length === 3) {
      clone.rotation.set(animCfg.initialRotation[0], animCfg.initialRotation[1], animCfg.initialRotation[2]);
    }
    if (animCfg?.initialScale && animCfg.initialScale !== 1) {
      clone.scale.multiplyScalar(animCfg.initialScale);
    }

    return clone;
  }, [sourceGroup, labelMaps, effectiveTheme.mode, animCfg]);

  useEffect(() => {
    const atomizer = findObjectFuzzy(clonedScene, ["atomizer_head", animCfg?.nozzleNodeName, "atomizer"]);
    const nozzleTip = findObjectFuzzy(clonedScene, ["nozzle_tip", animCfg?.nozzleNodeName, "nozzle", "atomizer_head"]);
    const cap = findObjectFuzzy(clonedScene, ["cap_assembly", animCfg?.capNodeName, "cap", "Cap"]);

    atomizerRef.current = atomizer;
    nozzleTipRef.current = nozzleTip;
    capRef.current = cap;

    if (atomizer) {
      baseAtomizerYRef.current = atomizer.position.y;
    }
    if (cap) {
      baseCapPosRef.current.copy(cap.position);
      cap.rotation.set(0, 0, 0);
    }

    swingPhaseRef.current = 0;
    swingWeightRef.current = isSwinging && !reducedMotion ? 1 : 0;

    return () => {
      if (atomizer) gsap.killTweensOf(atomizer.position);
      if (cap) {
        gsap.killTweensOf(cap.position);
        gsap.killTweensOf(cap.rotation);
      }
      if (bottleRootRef.current) gsap.killTweensOf(bottleRootRef.current.rotation);
      clonedScene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material?.dispose();
          }
        }
      });
    };
  }, [clonedScene, animCfg?.capNodeName, animCfg?.nozzleNodeName]);

  useEffect(() => {
    let active = true;
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => {
        if (active) labelMaps.redraw();
      });
    }
    return () => {
      active = false;
      labelMaps.dispose();
    };
  }, [labelMaps]);

  useEffect(() => {
    const group = entranceRef.current;
    if (!group) return;
    if (reducedMotion) {
      group.scale.setScalar(scale);
      group.position.y = 0;
      return;
    }

    const tl = gsap.timeline();
    tl.fromTo(
      group.scale,
      { x: scale * 0.88, y: scale * 0.88, z: scale * 0.88 },
      { x: scale, y: scale, z: scale, duration: 1.1, ease: "power3.out" },
      0,
    );
    tl.fromTo(
      group.position,
      { y: -0.16 },
      { y: 0, duration: 1.1, ease: "power3.out" },
      0,
    );
    return () => {
      tl.kill();
    };
  }, [product.slug, product.modelVersion, reducedMotion, scale]);

  useEffect(() => {
    const cap = capRef.current;
    if (!cap || !supportsCap) return;

    const basePos = baseCapPosRef.current;

    if (reducedMotion) {
      if (capRemoved) {
        cap.position.set(basePos.x + 0.36, basePos.y + 0.5, basePos.z - 0.1);
        cap.rotation.set(0.08, -0.32, -0.26);
      } else {
        cap.position.copy(basePos);
        cap.rotation.set(0, 0, 0);
      }
      return;
    }

    const tl = gsap.timeline();
    if (capRemoved) {
      tl.to(cap.position, {
        y: basePos.y + 0.52,
        duration: 0.34,
        ease: "power2.out",
        overwrite: "auto",
      });
      tl.to(
        cap.position,
        {
          x: basePos.x + 0.36,
          y: basePos.y + 0.5,
          z: basePos.z - 0.1,
          duration: 0.42,
          ease: "power3.inOut",
        },
        0.18,
      );
      tl.to(
        cap.rotation,
        {
          x: 0.08,
          y: -0.32,
          z: -0.26,
          duration: 0.48,
          ease: "power3.inOut",
          overwrite: "auto",
        },
        0.14,
      );
    } else {
      tl.to(cap.rotation, {
        x: 0,
        y: 0,
        z: 0,
        duration: 0.36,
        ease: "power2.inOut",
        overwrite: "auto",
      });
      tl.to(
        cap.position,
        {
          x: basePos.x,
          y: basePos.y + 0.48,
          z: basePos.z,
          duration: 0.28,
          ease: "power2.out",
          overwrite: "auto",
        },
        0,
      );
      tl.to(cap.position, {
        y: basePos.y,
        duration: 0.28,
        ease: "power2.in",
      });
    }

    return () => {
      tl.kill();
    };
  }, [capRemoved, supportsCap, reducedMotion]);

  useEffect(() => {
    if (sprayKey === 0 || !supportsSpray) return;

    const atomizer = atomizerRef.current;
    const bottle = bottleRootRef.current;
    const baseY = baseAtomizerYRef.current;

    const fireSpray = () => {
      playSoftSpraySound();

      const tip = nozzleTipRef.current || bottleRootRef.current;
      if (!tip) return;
      tip.updateWorldMatrix(true, false);

      const worldOrigin = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      tip.getWorldPosition(worldOrigin);
      tip.getWorldQuaternion(worldQuat);
      if (!nozzleTipRef.current) {
        worldOrigin.y += 0.85;
      }

      const worldDir = new THREE.Vector3(0, 0.05, 1)
        .applyQuaternion(worldQuat)
        .normalize();

      onLocalMistEmit?.(worldOrigin, worldDir);

      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const ndcOrigin = worldOrigin.clone().project(camera);
        const ndcAhead = worldOrigin.clone().add(worldDir).project(camera);

        const screenX = rect.left + (ndcOrigin.x * 0.5 + 0.5) * rect.width;
        const screenY = rect.top + (-ndcOrigin.y * 0.5 + 0.5) * rect.height;
        const aheadX = rect.left + (ndcAhead.x * 0.5 + 0.5) * rect.width;
        const aheadY = rect.top + (-ndcAhead.y * 0.5 + 0.5) * rect.height;

        const viewDir = worldDir.clone().transformDirection(camera.matrixWorldInverse);

        emitViewportSpray({
          screenX,
          screenY,
          dirX: aheadX - screenX,
          dirY: aheadY - screenY,
          dirZ: viewDir.z,
          tintHex: mistTintRef.current,
        });
      }
    };

    if (reducedMotion || !atomizer) {
      fireSpray();
      return;
    }

    const tl = gsap.timeline();
    tl.to(atomizer.position, {
      y: baseY - 0.056,
      duration: 0.085,
      ease: "power2.out",
      onComplete: fireSpray,
    });
    tl.to(atomizer.position, {
      y: baseY,
      duration: 0.24,
      delay: 0.055,
      ease: "power3.out",
    });

    if (bottle) {
      gsap.fromTo(
        bottle.rotation,
        { x: 0 },
        {
          x: -0.022,
          duration: 0.085,
          yoyo: true,
          repeat: 1,
          ease: "power2.out",
          overwrite: "auto",
          onComplete: () => {
            if (bottleRootRef.current) bottleRootRef.current.rotation.x = 0;
          },
        },
      );
    }

    return () => {
      tl.kill();
    };
  }, [
    sprayKey,
    supportsSpray,
    reducedMotion,
    camera,
    gl,
    emitViewportSpray,
    onLocalMistEmit,
  ]);

  useFrame((_, delta) => {
    if (!bottleRootRef.current || !interactive) return;

    const dt = Math.min(delta, 0.05);
    const targetWeight = isSwinging && !reducedMotion ? 1 : 0;
    swingWeightRef.current = THREE.MathUtils.damp(
      swingWeightRef.current,
      targetWeight,
      5.2,
      dt,
    );

    if (isSwinging && !reducedMotion) {
      swingPhaseRef.current += dt * 1.45;
    }

    const w = swingWeightRef.current;
    const phase = swingPhaseRef.current;

    bottleRootRef.current.rotation.z = Math.sin(phase) * 0.058 * w;
    bottleRootRef.current.rotation.y = defaultYaw + Math.sin(phase * 0.5) * 0.075 * w;
    bottleRootRef.current.position.x = -Math.sin(phase) * 0.062 * w;
    bottleRootRef.current.position.y = (1 - Math.cos(phase)) * 0.014 * w;
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!interactive) return;
    event.stopPropagation();
    // Allow generous pointer slop (18px) for high-DPR mobile touch taps
    if (event.delta > 18) return;
    onRequestInteract?.();
  };

  return (
    <group ref={entranceRef}>
      <group
        ref={bottleRootRef}
        rotation={[0, defaultYaw, 0]}
        onClick={handleClick}
        onPointerOver={
          interactive
            ? (e) => {
                e.stopPropagation();
                onHoverChange?.(true);
              }
            : undefined
        }
        onPointerOut={
          interactive
            ? (e) => {
                e.stopPropagation();
                onHoverChange?.(false);
              }
            : undefined
        }
      >
        <primitive object={clonedScene} />
      </group>
    </group>
  );
}
