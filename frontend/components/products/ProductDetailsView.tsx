"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Heart,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCustomerAuth } from "@/context/AuthContext";
import type { StudioLightingMode } from "@/components/3d/EnvironmentLighting";
import type {
  CameraAnglePreset,
  PerfumeViewerHandle,
} from "@/components/3d/PerfumeViewer";
import { usePerfumeInteraction } from "@/components/3d/usePerfumeInteraction";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { useCart } from "@/components/store/CartProvider";
import { getPerfumePriceForSize, type PerfumeProduct } from "@/data/perfumes";
import styles from "./ProductDetailsView.module.css";

const PerfumeViewer = dynamic(
  () => import("@/components/3d/PerfumeViewer").then((mod) => mod.PerfumeViewer),
  { ssr: false },
);

const LIGHTING_MODES: Array<{ id: StudioLightingMode; label: string }> = [
  { id: "atelier", label: "Atelier" },
  { id: "obsidian", label: "Noir" },
  { id: "crystal", label: "Daylight" },
];

const ANGLES: Array<{ id: CameraAnglePreset; label: string }> = [
  { id: "front", label: "Front" },
  { id: "side", label: "Side" },
  { id: "back", label: "Back" },
  { id: "top", label: "Top" },
  { id: "base", label: "Base" },
];

export function ProductDetailsView({ product }: { product: PerfumeProduct }) {
  const { addToCart, startBuyNow } = useCart();
  const { wishlistIds, toggleWishlist } = useCustomerAuth();
  const isSaved = wishlistIds.has(product.id);
  const viewerRef = useRef<PerfumeViewerHandle>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [selectedSize, setSelectedSize] = useState(product.defaultSize);
  const [quantity, setQuantity] = useState(1);
  const [lightingMode, setLightingMode] = useState<StudioLightingMode>("atelier");
  const [autoRotate, setAutoRotate] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const supportsCap =
    product.modelType !== "IMAGE" &&
    (product.animationConfiguration?.supportsCapAnimation ?? product.hasRemovableCap);
  const supportsSpray =
    product.modelType !== "IMAGE" &&
    (product.animationConfiguration?.supportsSprayAnimation ?? true);

  const {
    sprayKey,
    capOpen,
    isSwinging,
    handleBottleInteract,
  } = usePerfumeInteraction(`${product.id}-v${product.modelVersion ?? 1}`, {
    supportsCapAnimation: supportsCap,
    supportsSprayAnimation: supportsSpray,
  });

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen unavailable in restricted embedded frame
    }
  };

  const unitPrice = getPerfumePriceForSize(product, selectedSize);
  const originalUnitPrice = product.originalPrice
    ? Math.round((product.originalPrice * selectedSize) / Math.max(product.defaultSize, 1))
    : unitPrice;
  const onSale =
    Boolean(product.saleEnabled) && originalUnitPrice > unitPrice;
  const outOfStock = product.stock <= 0;

  return (
    <div className={styles.page}>
      <Navbar />

      <div className={styles.breadcrumb}>
        <Link href="/products" className={styles.backLink}>
          <ArrowLeft size={14} strokeWidth={1.5} /> Back to Collection
        </Link>
        <span>
          {product.brand} · {product.category} · {product.concentration}
        </span>
      </div>

      <main className={styles.splitLayout}>
        <section className={styles.viewerStage} ref={stageRef} aria-label="3D Product Viewer">
          <div className={styles.topOverlayBar}>
            <div className={styles.pillBar}>
              {LIGHTING_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`${styles.tabBtn} ${
                    lightingMode === m.id ? styles.tabBtnActive : ""
                  }`}
                  onClick={() => setLightingMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className={styles.pillBar}>
              <button
                type="button"
                className={`${styles.tabBtn} ${autoRotate ? styles.tabBtnActive : ""}`}
                onClick={() => setAutoRotate((a) => !a)}
              >
                {autoRotate ? "Pause Rotation" : "Auto Rotate"}
              </button>
              <button
                type="button"
                className={styles.circleControl}
                onClick={() => viewerRef.current?.zoomBy(-0.6)}
                aria-label="Zoom in"
                title="Zoom in"
              >
                <Plus size={13} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                className={styles.circleControl}
                onClick={() => viewerRef.current?.zoomBy(0.6)}
                aria-label="Zoom out"
                title="Zoom out"
              >
                <Minus size={13} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                className={styles.circleControl}
                onClick={() => viewerRef.current?.resetView()}
                aria-label="Reset camera view"
                title="Reset view"
              >
                <RotateCcw size={12} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                className={styles.circleControl}
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen 3D viewer"
                title="Fullscreen"
              >
                {isFullscreen ? <Minimize2 size={12} strokeWidth={1.5} /> : <Maximize2 size={12} strokeWidth={1.5} />}
              </button>
            </div>
          </div>

          <PerfumeViewer
            ref={viewerRef}
            className={styles.canvasWrap}
            product={product}
            sprayKey={sprayKey}
            capRemoved={capOpen}
            isSwinging={isSwinging && !autoRotate}
            lightingMode={lightingMode}
            autoRotate={autoRotate}
            onSpray={handleBottleInteract}
          />

          <div className={styles.bottomOverlayBar}>
            <div className={styles.angleGroup} aria-label="Camera angles">
              {ANGLES.map((angle) => (
                <button
                  key={angle.id}
                  type="button"
                  className={styles.tabBtn}
                  onClick={() => viewerRef.current?.setAngle(angle.id)}
                >
                  {angle.label}
                </button>
              ))}
            </div>

          </div>
        </section>

        <section className={styles.detailsPanel}>
          <p className={styles.brandTag}>
            {product.brand} · {product.concentration}
          </p>
          <h1>{product.name}</h1>
          <p className={styles.descriptor}>{product.descriptor}</p>

          <div className={styles.priceRatingRow}>
            <span className={styles.priceValue}>
              {onSale && (
                <s style={{ opacity: 0.5, marginRight: "10px", fontSize: "16px" }}>
                  €{originalUnitPrice * quantity}
                </s>
              )}
              €{unitPrice * quantity}
            </span>
            <span className={styles.ratingText}>
              {product.rating.toFixed(1)} / 5 · {product.reviewCount.toLocaleString()} reviews
            </span>
          </div>

          <p className={styles.description}>{product.description}</p>

          <div className={styles.editorialSpecs}>
            <div className={styles.specRow}>
              <span>Fragrance Family</span>
              <strong>{product.family}</strong>
            </div>
            <div className={styles.specRow}>
              <span>Classification</span>
              <strong>{product.category}</strong>
            </div>
            <div className={styles.specRow}>
              <span>Longevity & Sillage</span>
              <strong>
                {product.longevity} · {product.sillage}
              </strong>
            </div>
            <div className={styles.specRow}>
              <span>Availability</span>
              <strong>
                {outOfStock ? "Out of stock" : `${product.stock} flacons in stock`}
              </strong>
            </div>
          </div>

          <div className={styles.pyramid}>
            <div className={styles.pyramidRow}>
              <span>Top Notes</span>
              <p>{product.notes.top}</p>
            </div>
            <div className={styles.pyramidRow}>
              <span>Heart Notes</span>
              <p>{product.notes.middle}</p>
            </div>
            <div className={styles.pyramidRow}>
              <span>Base Notes</span>
              <p>{product.notes.base}</p>
            </div>
          </div>

          <div className={styles.sizeRow}>
            <span>Volume</span>
            <div className={styles.sizeButtons}>
              {product.sizes.map((size) => (
                <button
                  key={size}
                  type="button"
                  className={`${styles.sizeBtn} ${
                    selectedSize === size ? styles.sizeBtnActive : ""
                  }`}
                  onClick={() => setSelectedSize(size)}
                >
                  {size} ml
                </button>
              ))}
            </div>
          </div>

          <div className={styles.purchaseRow}>
            <div className={styles.qtyControl}>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
              >
                <Minus size={13} />
              </button>
              <span>{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                aria-label="Increase quantity"
              >
                <Plus size={13} />
              </button>
            </div>

            <button
              type="button"
              className={styles.addBagBtn}
              disabled={outOfStock}
              style={outOfStock ? { opacity: 0.45, cursor: "not-allowed" } : undefined}
              onClick={() => addToCart(product, quantity, selectedSize, true)}
            >
              {outOfStock ? "Out of Stock" : "Add to Bag"}
            </button>

            <button
              type="button"
              className={styles.buyNowBtn}
              disabled={outOfStock}
              style={outOfStock ? { opacity: 0.45, cursor: "not-allowed" } : undefined}
              onClick={() => startBuyNow(product, quantity, selectedSize)}
            >
              Buy Now
            </button>

            <button
              type="button"
              className={styles.circleControl}
              onClick={() => void toggleWishlist(product.id)}
              aria-label={isSaved ? "Remove from wishlist" : "Save to wishlist"}
              title={isSaved ? "Saved to Wishlist" : "Save to Wishlist"}
              style={{
                width: "44px",
                height: "44px",
                borderColor: isSaved ? "#c9a66b" : undefined,
                color: isSaved ? "#e6c78d" : undefined,
              }}
            >
              <Heart size={16} fill={isSaved ? "currentColor" : "none"} />
            </button>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
