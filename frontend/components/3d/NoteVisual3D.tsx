"use client";

import { useCallback, useEffect, useRef } from "react";
import * as THREE from "three";
import {
  getStudioEnvironment,
  renderStudioSceneToCanvas,
} from "./catalogRenderer";

export type NoteVisualKind = "citrus" | "rose" | "amber";

interface NoteVisual3DProps {
  kind: NoteVisualKind;
}

function createCitrusMaps() {
  const isCompact =
    typeof window !== "undefined" &&
    (window.innerWidth < 768 ||
      Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
  const size = isCompact ? 256 : 512;
  const poreCount = isCompact ? 1600 : 4800;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, "#6d7427");
  grad.addColorStop(0.28, "#a68c2e");
  grad.addColorStop(0.65, "#c59835");
  grad.addColorStop(1, "#7b6e24");
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#888888";
  bCtx.fillRect(0, 0, size, size);

  // Oil-gland citrus pores
  for (let i = 0; i < poreCount; i += 1) {
    const x = (i * 173 + (i % 19) * 31) % size;
    const y = (i * 293 + (i % 23) * 17) % size;
    const r = 1 + (i % 3) * 0.7;

    cCtx.fillStyle =
      i % 3 === 0 ? "rgba(78, 66, 16, 0.28)" : "rgba(232, 198, 98, 0.16)";
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = i % 4 === 0 ? "#4f4f4f" : "#646464";
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { colorMap, bumpMap };
}

function createWoodMaps() {
  const isCompact =
    typeof window !== "undefined" &&
    (window.innerWidth < 768 ||
      Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
  const size = isCompact ? 256 : 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  cCtx.fillStyle = "#2b1c12";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#7a7a7a";
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i += 1) {
    const x = (i / 240) * size;
    const w = 1 + (i % 4);
    const isResin = i % 17 === 0;
    cCtx.fillStyle = isResin
      ? "rgba(176, 108, 36, 0.55)"
      : i % 2 === 0
        ? "rgba(18, 10, 6, 0.5)"
        : "rgba(68, 46, 30, 0.45)";
    cCtx.fillRect(x, 0, w, size);

    bCtx.fillStyle = i % 3 === 0 ? "#4c4c4c" : "#a8a8a8";
    bCtx.fillRect(x, 0, w, size);
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { colorMap, bumpMap };
}

function buildBergamotGroup(texturesToDispose: THREE.Texture[]) {
  const group = new THREE.Group();
  const { colorMap, bumpMap } = createCitrusMaps();
  texturesToDispose.push(colorMap, bumpMap);

  // Sculpted Calabrian bergamot silhouette (slight pear-neck + natural ribs)
  const fruitGeo = new THREE.SphereGeometry(0.64, 48, 36);
  const pos = fruitGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const angle = Math.atan2(z, x);
    const rib = 1 + Math.sin(angle * 5) * 0.024;
    const neckTaper = y > 0.22 ? 1 - (y - 0.22) * 0.28 : 1;
    const flatBottom = y < -0.35 ? 0.92 : 1;

    x *= rib * neckTaper * 1.04;
    z *= rib * neckTaper * 1.04;
    y *= 0.96 * flatBottom;
    pos.setXYZ(i, x, y, z);
  }
  fruitGeo.computeVertexNormals();

  const fruitMat = new THREE.MeshPhysicalMaterial({
    map: colorMap,
    bumpMap,
    bumpScale: 0.024,
    roughness: 0.44,
    metalness: 0.02,
    clearcoat: 0.3,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.25,
  });
  const fruit = new THREE.Mesh(fruitGeo, fruitMat);
  fruit.position.y = -0.06;
  group.add(fruit);

  // Woody stem & calyx star
  const stemMat = new THREE.MeshStandardMaterial({
    color: "#3f3820",
    roughness: 0.72,
  });
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.055, 0.2, 16),
    stemMat,
  );
  stem.position.set(0, 0.61, 0);
  stem.rotation.z = 0.08;
  group.add(stem);

  // Botanical leaves
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.22, 0.16, 0.46, 0.04);
  leafShape.quadraticCurveTo(0.22, -0.14, 0, 0);

  const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 2,
  });
  const lPos = leafGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < lPos.count; i += 1) {
    const lx = lPos.getX(i);
    const ly = lPos.getY(i);
    const lz = lPos.getZ(i);
    lPos.setZ(i, lz - Math.pow(lx, 2) * 0.32 + Math.abs(ly) * 0.12);
  }
  leafGeo.computeVertexNormals();

  const leafMat = new THREE.MeshPhysicalMaterial({
    color: "#3c5624",
    roughness: 0.38,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
  });

  const leaf1 = new THREE.Mesh(leafGeo, leafMat);
  leaf1.position.set(0.02, 0.56, 0.02);
  leaf1.rotation.set(0.22, 0.35, 0.28);
  group.add(leaf1);

  const leaf2 = new THREE.Mesh(leafGeo, leafMat);
  leaf2.position.set(-0.02, 0.54, -0.02);
  leaf2.scale.set(0.8, 0.8, 0.8);
  leaf2.rotation.set(-0.2, Math.PI + 0.55, 0.36);
  group.add(leaf2);

  group.rotation.x = 0.22;
  return group;
}

function createPetalGeometry() {
  const geo = new THREE.PlaneGeometry(0.54, 0.66, 10, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const u = pos.getX(i) / 0.54; // -0.5..0.5
    const rawV = pos.getY(i) / 0.66 + 0.5;
    if (!Number.isFinite(rawV)) {
      throw new Error(`Invalid rose petal vertex coordinate at index ${i}`);
    }
    const v = THREE.MathUtils.clamp(rawV, 0, 1); // 0..1 from base to tip

    // Taper base narrowly, flare gently near upper third, round tip
    const widthProfile = Math.sin(Math.pow(v, 0.65) * Math.PI * 0.92);
    const x = u * 0.58 * (0.28 + widthProfile * 0.88);
    const y = v * 0.64;

    // Cup petal inward + softly curl top rim outward
    const cupZ = Math.pow(u * 2, 2) * 0.12 + Math.sin(v * Math.PI) * 0.08;
    const tipCurl = v > 0.72 ? -Math.pow((v - 0.72) / 0.28, 2) * 0.14 : 0;
    pos.setXYZ(i, x, y, cupZ + tipCurl);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildDamaskRoseGroup() {
  const group = new THREE.Group();
  const petalGeo = createPetalGeometry();

  const innerMat = new THREE.MeshPhysicalMaterial({
    color: "#883534",
    sheen: 0.9,
    sheenColor: new THREE.Color("#e89b94"),
    roughness: 0.62,
    side: THREE.DoubleSide,
  });

  const outerMat = new THREE.MeshPhysicalMaterial({
    color: "#ab4c48",
    sheen: 0.85,
    sheenColor: new THREE.Color("#f0b5ac"),
    roughness: 0.55,
    side: THREE.DoubleSide,
  });

  // Concentric botanical whorls
  const tiers = [
    { count: 5, radius: 0.08, tilt: 0.26, scale: 0.55, y: -0.1, mat: innerMat },
    { count: 6, radius: 0.16, tilt: 0.48, scale: 0.75, y: -0.14, mat: innerMat },
    { count: 7, radius: 0.24, tilt: 0.72, scale: 0.94, y: -0.18, mat: outerMat },
    { count: 8, radius: 0.31, tilt: 0.98, scale: 1.08, y: -0.22, mat: outerMat },
  ];

  tiers.forEach((tier, tIdx) => {
    for (let i = 0; i < tier.count; i += 1) {
      const angle = (i / tier.count) * Math.PI * 2 + tIdx * 0.46;
      const petalHolder = new THREE.Group();
      petalHolder.rotation.y = angle;

      const petal = new THREE.Mesh(petalGeo, tier.mat);
      petal.position.set(0, tier.y, tier.radius);
      petal.rotation.x = tier.tilt;
      petal.scale.setScalar(tier.scale);
      petalHolder.add(petal);
      group.add(petalHolder);
    }
  });

  // Warm golden stamen heart
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 16, 12),
    new THREE.MeshStandardMaterial({ color: "#d4a450", roughness: 0.5 }),
  );
  core.position.y = 0.02;
  group.add(core);

  // Calyx sepals & short stem underneath
  const sepalMat = new THREE.MeshStandardMaterial({
    color: "#394f2d",
    roughness: 0.65,
  });
  for (let i = 0; i < 5; i += 1) {
    const sepal = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 6), sepalMat);
    const angle = (i / 5) * Math.PI * 2;
    sepal.position.set(Math.sin(angle) * 0.16, -0.26, Math.cos(angle) * 0.16);
    sepal.rotation.set(Math.cos(angle) * 0.85, 0, -Math.sin(angle) * 0.85);
    group.add(sepal);
  }

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.042, 0.42, 12),
    sepalMat,
  );
  stem.position.y = -0.46;
  group.add(stem);

  group.rotation.x = 0.42;
  group.position.y = 0.05;
  return group;
}

function buildOudAndAmberGroup(texturesToDispose: THREE.Texture[]) {
  const group = new THREE.Group();
  const { colorMap, bumpMap } = createWoodMaps();
  texturesToDispose.push(colorMap, bumpMap);

  // Sculpted agarwood / oud shard
  const woodGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.38, 22, 10);
  const wPos = woodGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < wPos.count; i += 1) {
    const x = wPos.getX(i);
    const y = wPos.getY(i);
    const z = wPos.getZ(i);
    const angle = Math.atan2(z, x);
    const ridge = 1 + Math.sin(angle * 7 + y * 2.5) * 0.14;
    wPos.setXYZ(i, x * ridge, y, z * ridge * 0.78);
  }
  woodGeo.computeVertexNormals();

  const woodMat = new THREE.MeshStandardMaterial({
    map: colorMap,
    bumpMap,
    bumpScale: 0.035,
    roughness: 0.76,
    metalness: 0.04,
  });
  const oudWood = new THREE.Mesh(woodGeo, woodMat);
  oudWood.rotation.set(0.18, 0.2, -0.48);
  oudWood.position.set(-0.12, 0.04, -0.06);
  group.add(oudWood);

  // Glowing translucent amber resin crystals
  const amberMat = new THREE.MeshPhysicalMaterial({
    color: "#e6952a",
    attenuationColor: new THREE.Color("#8a3c07"),
    attenuationDistance: 0.9,
    transmission: 0.84,
    ior: 1.54,
    thickness: 0.85,
    roughness: 0.07,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    emissive: new THREE.Color("#522103"),
    emissiveIntensity: 0.35,
    envMapIntensity: 1.65,
  });

  const makeCrystal = (radius: number, stretch: [number, number, number]) => {
    const cGeo = new THREE.IcosahedronGeometry(radius, 1);
    const cPos = cGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cPos.count; i += 1) {
      const k = 1 + Math.sin(i * 2.7) * 0.12;
      cPos.setXYZ(
        i,
        cPos.getX(i) * stretch[0] * k,
        cPos.getY(i) * stretch[1] * k,
        cPos.getZ(i) * stretch[2] * k,
      );
    }
    cGeo.computeVertexNormals();
    return new THREE.Mesh(cGeo, amberMat);
  };

  const mainAmber = makeCrystal(0.32, [1.15, 0.92, 0.85]);
  mainAmber.position.set(0.28, -0.18, 0.24);
  mainAmber.rotation.set(0.4, 0.6, 0.2);
  group.add(mainAmber);

  const smallAmber = makeCrystal(0.19, [0.9, 1.25, 0.9]);
  smallAmber.position.set(-0.24, -0.34, 0.28);
  smallAmber.rotation.set(-0.3, 0.9, 0.4);
  group.add(smallAmber);

  const upperResin = makeCrystal(0.15, [1.1, 0.85, 0.95]);
  upperResin.position.set(0.16, 0.22, 0.18);
  group.add(upperResin);

  return group;
}

export function NoteVisual3D({ kind }: NoteVisual3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const userOffsetRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
  const isVisibleRef = useRef(false);
  const isHoveredRef = useRef(false);

  const buildScene = useCallback(() => {
    const scene = new THREE.Scene();
    scene.environment = getStudioEnvironment();

    const ambient = new THREE.AmbientLight("#f5ebda", 0.62);
    scene.add(ambient);

    const key = new THREE.SpotLight("#fff1d6", 54, 18, 0.48, 0.85);
    key.position.set(-2.6, 4.4, 4.2);
    scene.add(key);

    const rimColor =
      kind === "rose" ? "#e08c7a" : kind === "citrus" ? "#e5be63" : "#e39b3d";
    const rim = new THREE.PointLight(rimColor, 22, 12);
    rim.position.set(2.4, 1.0, -2.2);
    scene.add(rim);

    const fill = new THREE.PointLight("#9c7848", 9, 10);
    fill.position.set(-2.0, -1.4, 2.0);
    scene.add(fill);

    const textures: THREE.Texture[] = [];
    const subject =
      kind === "citrus"
        ? buildBergamotGroup(textures)
        : kind === "rose"
          ? buildDamaskRoseGroup()
          : buildOudAndAmberGroup(textures);

    const pivot = new THREE.Group();
    pivot.add(subject);
    scene.add(pivot);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 25);
    camera.position.set(0, 0.12, 3.35);
    camera.lookAt(0, 0, 0);

    const dispose = () => {
      textures.forEach((t) => t.dispose());
      subject.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material?.dispose();
          }
        }
      });
    };

    return { scene, camera, pivot, dispose };
  }, [kind]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const { scene, camera, pivot, dispose } = buildScene();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastTime = 0;
    let autoSpinYaw = 0;

    const drawOnce = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      renderStudioSceneToCanvas(canvas, scene, camera, rect.width, rect.height);
    };

    const tick = (now: number) => {
      if (!isVisibleRef.current) {
        rafRef.current = null;
        lastTime = 0;
        return;
      }

      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;

      if (!reducedMotion && dragRef.current === null) {
        const speed = isHoveredRef.current ? 0.65 : 0.28;
        autoSpinYaw += dt * speed;
      }

      pivot.rotation.y = THREE.MathUtils.lerp(
        pivot.rotation.y,
        autoSpinYaw + userOffsetRef.current.yaw,
        dt * 8,
      );
      pivot.rotation.x = THREE.MathUtils.lerp(
        pivot.rotation.x,
        userOffsetRef.current.pitch,
        dt * 8,
      );

      drawOnce();
      rafRef.current = reducedMotion ? null : requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (reducedMotion) {
        drawOnce();
        return;
      }
      if (rafRef.current === null && isVisibleRef.current) {
        lastTime = 0;
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        isVisibleRef.current = visible;
        if (visible) {
          startLoop();
        } else if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      },
      { rootMargin: "120px" },
    );
    io.observe(container);

    const ro = new ResizeObserver(() => {
      drawOnce();
    });
    ro.observe(container);

    drawOnce();

    return () => {
      io.disconnect();
      ro.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      dispose();
    };
  }, [buildScene]);

  return (
    <div
      ref={containerRef}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 2,
        cursor: "grab",
        touchAction: "pan-y",
      }}
      onPointerEnter={() => {
        isHoveredRef.current = true;
      }}
      onPointerLeave={() => {
        isHoveredRef.current = false;
        dragRef.current = null;
      }}
      onPointerDown={(e) => {
        dragRef.current = { x: e.clientX, y: e.clientY };
        if (e.pointerType !== "touch") {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        if (e.pointerType === "touch" && Math.abs(dy) > Math.abs(dx) * 1.25 && Math.abs(dx) < 6) {
          return;
        }
        if (e.pointerType === "touch" && Math.abs(dx) >= 6) {
          try {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
        }
        dragRef.current = { x: e.clientX, y: e.clientY };
        userOffsetRef.current.yaw += dx * 0.015;
        userOffsetRef.current.pitch = THREE.MathUtils.clamp(
          userOffsetRef.current.pitch + dy * 0.01,
          -0.45,
          0.45,
        );
      }}
      onPointerUp={(e) => {
        dragRef.current = null;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          width: "100%",
          height: "100%",
          display: "block",
        }}
      />
    </div>
  );
}
