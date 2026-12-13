"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { getPerfumeBySlug, type PerfumeProduct } from "@/data/perfumes";
import {
  getStudioEnvironment,
  loadGlbPrototype,
  renderStudioSceneToCanvas,
} from "./catalogRenderer";
import { createPerfumeLabelMaps, type GeneratedLabelMaps } from "./LabelTextureFactory";

const ATELIER_SLUGS = ["dior-jadore", "chanel-no5", "tom-ford-oud-wood"] as const;

export function CraftAtelier3D() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const userOffsetRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
  const isVisibleRef = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const products = ATELIER_SLUGS.map((slug) => getPerfumeBySlug(slug)).filter(
      (p): p is PerfumeProduct => Boolean(p),
    );
    if (products.length === 0) {
      setStatus("error");
      return;
    }

    let active = true;
    let disposed = false;
    const labelMapSets: GeneratedLabelMaps[] = [];
    const disposableMeshes: THREE.Mesh[] = [];
    const clonedMaterials: THREE.Material[] = [];

    const scene = new THREE.Scene();
    scene.environment = getStudioEnvironment();

    const ambient = new THREE.AmbientLight("#f5ebda", 0.52);
    scene.add(ambient);

    const key = new THREE.SpotLight("#fff0d4", 66, 22, 0.45, 0.82);
    key.position.set(-3.6, 5.4, 5.2);
    scene.add(key);

    const rim = new THREE.PointLight("#dba04a", 26, 16);
    rim.position.set(3.4, 1.4, -3.0);
    scene.add(rim);

    const fill = new THREE.PointLight("#9c723d", 10, 12);
    fill.position.set(-2.8, -1.2, 2.4);
    scene.add(fill);

    const pivot = new THREE.Group();
    scene.add(pivot);

    // Sculptural dark obsidian & champagne-gold atelier plinth
    const plinthGeo = new THREE.CylinderGeometry(1.78, 1.88, 0.08, 64);
    const plinthMat = new THREE.MeshPhysicalMaterial({
      color: "#13100d",
      roughness: 0.22,
      metalness: 0.2,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.4,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -1.0;
    pivot.add(plinth);
    disposableMeshes.push(plinth);

    const goldTrimGeo = new THREE.TorusGeometry(1.78, 0.012, 12, 64);
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: "#cca45d",
      metalness: 0.94,
      roughness: 0.2,
      envMapIntensity: 1.6,
    });
    const goldTrim = new THREE.Mesh(goldTrimGeo, goldTrimMat);
    goldTrim.rotation.x = Math.PI / 2;
    goldTrim.position.y = -0.96;
    pivot.add(goldTrim);
    disposableMeshes.push(goldTrim);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);

    const updateCamera = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      const dist = aspect < 0.85 ? 8.6 : aspect < 1.1 ? 7.6 : 6.9;
      camera.position.set(0, 0.55, dist);
      camera.lookAt(0, -0.05, 0);
    };

    const drawOnce = () => {
      if (disposed) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      updateCamera(rect.width, rect.height);
      renderStudioSceneToCanvas(canvas, scene, camera, rect.width, rect.height);
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastTime = 0;
    let baseYaw = -0.18;

    const tick = (now: number) => {
      if (!active || !isVisibleRef.current) {
        rafRef.current = null;
        lastTime = 0;
        return;
      }
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;

      if (!reducedMotion && dragRef.current === null) {
        baseYaw += dt * 0.18;
      }

      pivot.rotation.y = THREE.MathUtils.lerp(
        pivot.rotation.y,
        baseYaw + userOffsetRef.current.yaw,
        dt * 7,
      );
      pivot.rotation.x = THREE.MathUtils.lerp(
        pivot.rotation.x,
        userOffsetRef.current.pitch,
        dt * 7,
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

    Promise.all(products.map((p) => loadGlbPrototype(p.modelPath)))
      .then((prototypes) => {
        if (!active) return;

        const placements: Array<{
          pos: [number, number, number];
          rotY: number;
          scale: number;
        }> = [
          { pos: [0, 0.02, 0.34], rotY: 0.08, scale: 1.0 },
          { pos: [-1.08, -0.08, -0.24], rotY: 0.36, scale: 0.9 },
          { pos: [1.08, -0.08, -0.24], rotY: -0.36, scale: 0.9 },
        ];

        prototypes.forEach((proto, idx) => {
          const product = products[idx];
          const placement = placements[idx];
          const labelMaps = createPerfumeLabelMaps(product.labelTheme);
          labelMapSets.push(labelMaps);

          const clone = proto.clone(true);
          clone.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            if (child.name === "label_surface") {
              const isMetallic =
                product.labelTheme.mode === "gold-plaque" ||
                product.labelTheme.mode === "silver-plaque" ||
                product.labelTheme.mode === "ingot-stamp";

              const mat = new THREE.MeshStandardMaterial({
                map: labelMaps.map,
                transparent: labelMaps.transparent,
                alphaTest: labelMaps.transparent ? 0.05 : 0,
                metalness: isMetallic ? 0.72 : 0.08,
                roughness: isMetallic ? 0.28 : 0.62,
                envMapIntensity: 1.35,
                depthWrite: !labelMaps.transparent,
              });
              child.material = mat;
              clonedMaterials.push(mat);
            } else if (child.material instanceof THREE.Material) {
              const mat = child.material.clone();
              if ("envMapIntensity" in mat) {
                (mat as THREE.MeshStandardMaterial).envMapIntensity = 1.65;
              }
              child.material = mat;
              clonedMaterials.push(mat);
            }
          });

          clone.position.set(...placement.pos);
          clone.rotation.y = placement.rotY;
          clone.scale.setScalar(placement.scale);
          pivot.add(clone);
        });

        setStatus("ready");
        drawOnce();
        startLoop();

        if (typeof document !== "undefined" && "fonts" in document) {
          document.fonts.ready.then(() => {
            if (!active) return;
            labelMapSets.forEach((m) => m.redraw());
            drawOnce();
          });
        }
      })
      .catch(() => {
        if (active) setStatus("error");
      });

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
      { rootMargin: "150px" },
    );
    io.observe(container);

    const ro = new ResizeObserver(() => {
      drawOnce();
    });
    ro.observe(container);

    return () => {
      active = false;
      disposed = true;
      io.disconnect();
      ro.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      labelMapSets.forEach((m) => m.dispose());
      clonedMaterials.forEach((m) => m.dispose());
      disposableMeshes.forEach((m) => {
        m.geometry.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material.dispose();
        }
      });
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 1,
        cursor: "grab",
        touchAction: "pan-y",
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
        userOffsetRef.current.yaw += dx * 0.012;
        userOffsetRef.current.pitch = THREE.MathUtils.clamp(
          userOffsetRef.current.pitch + dy * 0.008,
          -0.25,
          0.35,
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
      onPointerLeave={() => {
        if (dragRef.current) return;
        dragRef.current = null;
      }}
    >
      <canvas
        ref={canvasRef}
        aria-label="Interactive 3D Maison Ambre perfume atelier showcase"
        style={{
          width: "100%",
          height: "100%",
          display: "block",
        }}
      />

      {status === "loading" && (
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
          Preparing atelier...
        </div>
      )}

      {status === "error" && (
        <div
          role="status"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            pointerEvents: "none",
            color: "#9f8c6c",
            fontSize: "12px",
          }}
        >
          Atelier 3D scene unavailable
        </div>
      )}
    </div>
  );
}
