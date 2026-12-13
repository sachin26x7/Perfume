"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import type { PerfumeViewerHandle } from "@/components/3d/PerfumeViewer";
import { usePerfumeInteraction } from "@/components/3d/usePerfumeInteraction";
import { PERFUMES, type PerfumeProduct } from "@/data/perfumes";
import styles from "./PerfumeHeroExperience.module.css";

const PerfumeViewer = dynamic(
  () => import("@/components/3d/PerfumeViewer").then((mod) => mod.PerfumeViewer),
  {
    ssr: false,
    loading: () => (
      <div className={styles.canvasStage} aria-hidden="true">
        <div className="scene-fallback" />
      </div>
    ),
  },
);

const HERO_FEATURED_SLUGS = [
  "tom-ford-oud-wood",
  "chanel-no5",
  "dior-sauvage",
  "dior-jadore",
];

export interface PerfumeHeroExperienceProps {
  products?: PerfumeProduct[];
  onDiscoverCollection: () => void;
}

export function PerfumeHeroExperience({
  products = PERFUMES,
  onDiscoverCollection,
}: PerfumeHeroExperienceProps) {
  const [featuredIdx, setFeaturedIdx] = useState(0);
  const viewerRef = useRef<PerfumeViewerHandle>(null);

  const featuredList = HERO_FEATURED_SLUGS.map((slug) =>
    products.find((p) => p.slug === slug),
  ).filter((p): p is PerfumeProduct => Boolean(p));
  const pool = featuredList.length > 0 ? featuredList : products.length > 0 ? products.slice(0, 4) : PERFUMES.slice(0, 4);

  const activePerfume = pool[featuredIdx % pool.length] ?? PERFUMES[0];
  const supportsCap =
    activePerfume.modelType !== "IMAGE" &&
    (activePerfume.animationConfiguration?.supportsCapAnimation ?? activePerfume.hasRemovableCap);
  const supportsSpray =
    activePerfume.modelType !== "IMAGE" &&
    (activePerfume.animationConfiguration?.supportsSprayAnimation ?? true);

  const {
    interactionState,
    sprayKey,
    capOpen,
    isSwinging,
    handleBottleInteract,
  } = usePerfumeInteraction(`${activePerfume.id}-v${activePerfume.modelVersion ?? 1}`, {
    supportsCapAnimation: supportsCap,
    supportsSprayAnimation: supportsSpray,
  });

  const isPressing = interactionState === "SPRAYING";

  return (
    <section className={styles.hero} id="home">
      <div className={styles.grain} />

      <div className={styles.eyebrow}>
        <span /> THE ART OF FRAGRANCE <span />
      </div>

      <div className={styles.heading}>
        <p className={styles.headingTag}>
          {activePerfume.brand} · {activePerfume.name}
        </p>
        <h1>
          Experience
          <br />
          <em>the Essence.</em>
        </h1>
      </div>

      <div
        className={`${styles.productGlow} ${isPressing ? styles.productGlowActive : ""}`}
        style={{
          background: `radial-gradient(ellipse, ${activePerfume.accentColor}30, rgba(122, 86, 43, 0.06) 38%, transparent 70%)`,
        }}
      />

      <PerfumeViewer
        ref={viewerRef}
        className={styles.canvasStage}
        product={activePerfume}
        sprayKey={sprayKey}
        capRemoved={capOpen}
        isSwinging={isSwinging}
        lightingMode="atelier"
        showDust
        onSpray={handleBottleInteract}
      />

      <div className={styles.copyBlock}>
        <p>One touch. An unforgettable fragrance.</p>
        <div className={styles.heroLinkRow}>
          <button type="button" className="text-link" onClick={onDiscoverCollection}>
            Discover the Collection
          </button>
          <Link href="/products" className="text-link">
            Explore Catalog
          </Link>
        </div>
      </div>

      <div className={styles.sideNote}>
        {activePerfume.concentration} <span>·</span> {activePerfume.brand}
      </div>

      <div className={styles.controlsBar}>
        <div className={styles.heroSwitcher} role="tablist" aria-label="Featured fragrances">
          {pool.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={idx === featuredIdx}
              className={`${styles.switcherBtn} ${idx === featuredIdx ? styles.switcherBtnActive : ""}`}
              onClick={() => setFeaturedIdx(idx)}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div className={styles.studioControls}>
          <button
            type="button"
            className={styles.iconControl}
            onClick={() => viewerRef.current?.zoomBy(-0.65)}
            aria-label="Zoom in on perfume bottle"
            title="Zoom in"
          >
            <Plus size={14} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className={styles.iconControl}
            onClick={() => viewerRef.current?.zoomBy(0.65)}
            aria-label="Zoom out from perfume bottle"
            title="Zoom out"
          >
            <Minus size={14} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className={styles.iconControl}
            onClick={() => viewerRef.current?.resetView()}
            aria-label="Reset camera view"
            title="Reset view"
          >
            <RotateCcw size={13} strokeWidth={1.5} />
          </button>
        </div>

      </div>

      <div className={styles.bottomBar}>
        <span>01 — 12</span>
        <span className={styles.scrollLabel}>Scroll to explore</span>
        <span>Atelier Edition</span>
      </div>
    </section>
  );
}
