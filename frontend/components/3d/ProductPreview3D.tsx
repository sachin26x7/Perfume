"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { PerfumeProduct } from "@/data/perfumes";
import { resolveAssetUrl } from "@/services/api";
import {
  buildCardScene,
  loadProductPrototype,
  renderCardToCanvas,
  type CardSceneInstance,
} from "./catalogRenderer";

interface ProductPreview3DProps {
  product: PerfumeProduct;
  hovered: boolean;
}

export function ProductPreview3D({ product, hovered }: ProductPreview3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instanceRef = useRef<CardSceneInstance | null>(null);
  const rafRef = useRef<number | null>(null);

  const hoveredRef = useRef(hovered);
  hoveredRef.current = hovered;

  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const yawOffsetRef = useRef(0);
  const pitchOffsetRef = useRef(0);
  const hoverPhaseRef = useRef(0);
  const lastTimeRef = useRef(0);

  const [inView, setInView] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  const drawFrame = useCallback(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const inst = instanceRef.current;
    if (!container || !canvas || !inst) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    renderCardToCanvas(canvas, inst, rect.width, rect.height);
  }, []);

  const stepAnimation = useCallback(
    (now: number) => {
      const inst = instanceRef.current;
      if (!inst) {
        rafRef.current = null;
        return;
      }

      const dt = lastTimeRef.current
        ? Math.min((now - lastTimeRef.current) / 1000, 0.05)
        : 0.016;
      lastTimeRef.current = now;

      const isActive = hoveredRef.current || dragRef.current !== null;
      if (hoveredRef.current && dragRef.current === null) {
        hoverPhaseRef.current += dt * 1.5;
      }

      const targetY =
        -0.34 +
        yawOffsetRef.current +
        (hoveredRef.current ? Math.sin(hoverPhaseRef.current) * 0.34 : 0);
      const targetX = THREE.MathUtils.clamp(pitchOffsetRef.current, -0.45, 0.45);
      const targetRim = hoveredRef.current ? 30 : 22;

      inst.pivot.rotation.y = THREE.MathUtils.lerp(inst.pivot.rotation.y, targetY, dt * 6);
      inst.pivot.rotation.x = THREE.MathUtils.lerp(inst.pivot.rotation.x, targetX, dt * 6);
      inst.rimLight.intensity = THREE.MathUtils.lerp(inst.rimLight.intensity, targetRim, dt * 6);

      drawFrame();

      const settled =
        !isActive &&
        Math.abs(inst.pivot.rotation.y - targetY) < 0.002 &&
        Math.abs(inst.pivot.rotation.x - targetX) < 0.002;

      if (!settled) {
        rafRef.current = requestAnimationFrame(stepAnimation);
      } else {
        inst.pivot.rotation.y = targetY;
        inst.pivot.rotation.x = targetX;
        drawFrame();
        lastTimeRef.current = 0;
        rafRef.current = null;
      }
    },
    [drawFrame],
  );

  const ensureAnimating = useCallback(() => {
    if (rafRef.current === null && instanceRef.current) {
      lastTimeRef.current = 0;
      rafRef.current = requestAnimationFrame(stepAnimation);
    }
  }, [stepAnimation]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || product.modelType === "IMAGE") return;
    let active = true;
    setStatus("loading");

    loadProductPrototype(product)
      .then((prototype) => {
        if (!active) return;
        const inst = buildCardScene(prototype, product);
        instanceRef.current = inst;
        setStatus("ready");
        drawFrame();

        if (typeof document !== "undefined" && "fonts" in document) {
          document.fonts.ready.then(() => {
            if (!active || !instanceRef.current) return;
            instanceRef.current.labelMaps.redraw();
            drawFrame();
          });
        }
      })
      .catch(() => {
        if (active) setStatus("error");
      });

    return () => {
      active = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (instanceRef.current) {
        instanceRef.current.dispose();
        instanceRef.current = null;
      }
    };
  }, [inView, product, drawFrame]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (instanceRef.current) drawFrame();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [drawFrame]);

  useEffect(() => {
    if (instanceRef.current) {
      ensureAnimating();
    }
  }, [hovered, ensureAnimating]);

  const imageSrc = resolveAssetUrl(product.images?.main || product.imagePath);

  if (product.modelType === "IMAGE" || (status === "error" && imageSrc)) {
    return (
      <div
        ref={containerRef}
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "grid",
          placeItems: "center",
          padding: "16px",
        }}
      >
        {imageSrc ? (
          <img
            src={imageSrc}
            alt={`${product.brand} ${product.name}`}
            style={{
              maxWidth: "85%",
              maxHeight: "85%",
              objectFit: "contain",
              filter: "drop-shadow(0 18px 24px rgba(0, 0, 0, 0.58))",
            }}
          />
        ) : (
          <span style={{ color: "#9f8c6c", fontSize: "12px" }}>No 3D model or image</span>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        cursor: dragRef.current ? "grabbing" : "grab",
        touchAction: "pan-y",
      }}
      onPointerDown={(e) => {
        dragRef.current = { x: e.clientX, y: e.clientY };
        if (e.pointerType !== "touch") {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore if pointer capture unavailable
          }
        }
        ensureAnimating();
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
        yawOffsetRef.current += dx * 0.015;
        pitchOffsetRef.current = THREE.MathUtils.clamp(
          pitchOffsetRef.current + dy * 0.01,
          -0.45,
          0.45,
        );
        ensureAnimating();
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
        aria-label={`Interactive 3D preview of ${product.brand} ${product.name}`}
        style={{
          width: "100%",
          height: "100%",
          display: "block",
        }}
      />

      {(status === "idle" || status === "loading") && (
        <div
          aria-live="polite"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            pointerEvents: "none",
            color: "#b79c6b",
            fontFamily: '"Italiana", Georgia, serif',
            fontSize: "13px",
            letterSpacing: "0.06em",
            opacity: 0.8,
          }}
        >
          Preparing flacon...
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
          3D preview unavailable
        </div>
      )}
    </div>
  );
}
