"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import Lenis from "lenis";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { NoteVisualKind } from "@/components/3d/NoteVisual3D";
import { disposeCatalogRenderer } from "@/components/3d/catalogRenderer";
import { usePerfumeInteraction } from "@/components/3d/usePerfumeInteraction";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { PerfumeHeroExperience } from "@/components/perfume/PerfumeHeroExperience";
import { useCart } from "@/components/store/CartProvider";
import { PERFUMES, type PerfumeProduct } from "@/data/perfumes";

const PerfumeViewer = dynamic(
  () => import("@/components/3d/PerfumeViewer").then((mod) => mod.PerfumeViewer),
  { ssr: false },
);

const NoteVisual3D = dynamic(
  () => import("@/components/3d/NoteVisual3D").then((mod) => mod.NoteVisual3D),
  { ssr: false },
);

const CraftAtelier3D = dynamic(
  () => import("@/components/3d/CraftAtelier3D").then((mod) => mod.CraftAtelier3D),
  { ssr: false },
);

const ingredients: Array<{
  index: string;
  name: string;
  text: string;
  className: string;
  kind: NoteVisualKind;
}> = [
  { index: "01", name: "Bergamot", text: "A bright beginning.", className: "ingredient-citrus", kind: "citrus" },
  { index: "02", name: "Damask rose", text: "The heart, in bloom.", className: "ingredient-rose", kind: "rose" },
  { index: "03", name: "Oud & amber", text: "A warmth that lingers.", className: "ingredient-amber", kind: "amber" },
];

export default function Storefront({
  products = PERFUMES,
}: {
  products?: PerfumeProduct[];
}) {
  const { addToCart } = useCart();
  const [activeProduct, setActiveProduct] = useState(0);

  const showcasePerfumes = (products.length > 0 ? products : PERFUMES).slice(0, 6);
  const currentPerfume = showcasePerfumes[activeProduct % showcasePerfumes.length] ?? PERFUMES[0];
  const supportsCap =
    currentPerfume.modelType !== "IMAGE" &&
    (currentPerfume.animationConfiguration?.supportsCapAnimation ?? currentPerfume.hasRemovableCap);
  const supportsSpray =
    currentPerfume.modelType !== "IMAGE" &&
    (currentPerfume.animationConfiguration?.supportsSprayAnimation ?? true);

  const {
    sprayKey: collectionSprayKey,
    capOpen: collectionCapOpen,
    isSwinging: collectionSwinging,
    handleBottleInteract: handleCollectionInteract,
  } = usePerfumeInteraction(`${currentPerfume.id}-v${currentPerfume.modelVersion ?? 1}`, {
    supportsCapAnimation: supportsCap,
    supportsSprayAnimation: supportsSpray,
  });

  useEffect(() => {
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }
    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    let frame = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    };
    frame = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
    };
  }, []);

  useEffect(() => {
    return () => {
      disposeCatalogRenderer();
    };
  }, []);

  const slideProduct = (direction: number) => {
    setActiveProduct(
      (current) => (current + direction + showcasePerfumes.length) % showcasePerfumes.length,
    );
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <main>
      <Navbar />

      <PerfumeHeroExperience products={products} onDiscoverCollection={() => scrollTo("collection")} />

      <section className="manifesto" id="story">
        <div className="section-index">
          A NOTE FROM THE HOUSE <span>01 / 03</span>
        </div>
        <div className="manifesto-copy">
          <p className="eyebrow">THE ART OF LEAVING AN IMPRESSION</p>
          <h2>
            Some things are
            <br />
            felt <em>before</em> they&apos;re seen.
          </h2>
          <p className="manifesto-body">
            We believe a fragrance is never just a fragrance. It is sculpted crystal, brushed
            metal, the room you fill, and the small and certain way you become impossible to forget.
          </p>
          <button type="button" className="text-link" onClick={() => scrollTo("notes")}>
            Our Point of View
          </button>
        </div>
        <div
          className="manifesto-image"
          role="img"
          aria-label="Sunlight on a quiet, sculptural interior"
        >
          <div className="image-caption">
            A quiet kind of presence <span>Paris, 08:14</span>
          </div>
        </div>
        <div className="manifesto-side">MAISON AMBRE — A STUDY IN SENSATION</div>
      </section>

      <section className="notes-section" id="notes">
        <div className="notes-heading">
          <p className="eyebrow">THE PALETTE OF A PERFUME</p>
          <h2>
            Nature, with
            <br />
            <em>intention.</em>
          </h2>
          <p className="notes-intro">
            Each composition unfolds in its own time. A first impression, a quiet revelation,
            and the beautiful things that remain.
          </p>
        </div>
        <div className="ingredient-list">
          {ingredients.map((ingredient) => (
            <article className={`ingredient-card ${ingredient.className}`} key={ingredient.index}>
              <div className="ingredient-visual">
                <span className="ingredient-visual-letter">{ingredient.name.slice(0, 1)}</span>
                <NoteVisual3D kind={ingredient.kind} />
                <span className="ingredient-index">{ingredient.index}</span>
              </div>
              <div className="ingredient-meta">
                <div>
                  <p>
                    {ingredient.index} — {ingredient.text}
                  </p>
                  <h3>{ingredient.name}</h3>
                </div>
              </div>
            </article>
          ))}
        </div>
        <div className="notes-footer">
          <span>Only what matters, nothing more.</span>
          <button type="button" className="text-link" onClick={() => scrollTo("collection")}>
            Inspect in 3D
          </button>
        </div>
      </section>

      <section className="collection-section" id="collection">
        <div className="collection-top">
          <div>
            <p className="eyebrow">THE FRAGRANCE SHOWROOM</p>
            <h2>
              Find your
              <br />
              <em>own note.</em>
            </h2>
          </div>
          <div className="collection-controls">
            <p>
              Twelve iconic flacons.
              <br />
              Inspect every bottle in 360°.
            </p>
            <div className="slider-buttons">
              <button
                type="button"
                onClick={() => slideProduct(-1)}
                aria-label="Previous fragrance"
              >
                <ArrowLeft size={16} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => slideProduct(1)}
                aria-label="Next fragrance"
              >
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>

        <div className="product-showcase">
          <div className="featured-product">
            <div
              className="featured-image"
              style={{
                background:
                  "radial-gradient(ellipse at 50% 45%, #2a2118 0%, #14110e 58%, #0a0908 100%)",
              }}
            >
              <PerfumeViewer
                product={currentPerfume}
                sprayKey={collectionSprayKey}
                capRemoved={collectionCapOpen}
                isSwinging={collectionSwinging}
                lightingMode="atelier"
                autoRotate={false}
                showDust={false}
                onSpray={handleCollectionInteract}
                className="w-full h-full"
              />
              <span className="featured-number">
                0{activeProduct + 1} / 0{showcasePerfumes.length}
              </span>
            </div>

            <div className="featured-info">
              <div>
                <p>{currentPerfume.brand}</p>
                <h3>{currentPerfume.name}</h3>
              </div>
              <span>{currentPerfume.family}</span>
              <span>{currentPerfume.defaultSize} ml</span>
              <span>
                {currentPerfume.saleEnabled &&
                currentPerfume.originalPrice &&
                currentPerfume.price < currentPerfume.originalPrice ? (
                  <>
                    <s style={{ opacity: 0.55, marginRight: "6px" }}>
                      €{currentPerfume.originalPrice}
                    </s>
                    €{currentPerfume.price}
                  </>
                ) : (
                  `€${currentPerfume.price}`
                )}
              </span>
            </div>
            <p className="featured-description">{currentPerfume.description}</p>
            <div className="featured-actions">
              <Link href={`/products/${currentPerfume.slug}`} className="outline-button">
                View Details
              </Link>
              <button
                type="button"
                className="add-button"
                disabled={currentPerfume.stock <= 0}
                onClick={() => addToCart(currentPerfume, 1, currentPerfume.defaultSize)}
              >
                {currentPerfume.stock <= 0 ? "Out of Stock" : "Add to Bag"}
              </button>
            </div>
          </div>

          <div className="product-index-list">
            {showcasePerfumes.map((product, index) => (
              <button
                type="button"
                className={`product-index-item ${index === activeProduct ? "selected" : ""}`}
                key={product.id}
                onClick={() => setActiveProduct(index)}
              >
                <span>0{index + 1}</span>
                <span>{product.name}</span>
                <span>{product.brand}</span>
              </button>
            ))}
            <p className="product-index-caption">
              Drag to rotate any bottle. Click once to lift the cap, and click again to spray.
            </p>
          </div>
        </div>

        <Link href="/products" className="collection-all">
          Explore All 12 Fragrances
        </Link>
      </section>

      <section className="craft-section">
        <div className="craft-image">
          <CraftAtelier3D />
          <span>THE HOUSE, AT WORK</span>
          <div className="craft-image-label">
            Sculpted in 3D
            <br />
            Crafted in Paris
          </div>
        </div>
        <div className="craft-copy">
          <p className="eyebrow">MADE SLOWLY. WORN FOREVER.</p>
          <h2>
            Beauty is in
            <br />
            the <em>considering.</em>
          </h2>
          <p>
            From glass bevel thickness to the refraction of golden liquid and the precise arc of
            atomized mist, every detail is engineered to be inspected up close in real time.
          </p>
          <div className="craft-stats">
            <div>
              <strong>12</strong>
              <span>
                Distinct 3D
                <br />
                Flacons
              </span>
            </div>
            <div>
              <strong>360°</strong>
              <span>
                Real-time
                <br />
                Inspection
              </span>
            </div>
          </div>
          <Link href="/products" className="text-link">
            Enter the Collection
          </Link>
        </div>
      </section>

      <section className="closing-section">
        <p className="eyebrow">A THOUGHT, LEFT WITH YOU</p>
        <h2>
          More than a fragrance.
          <br />
          <em>An identity.</em>
        </h2>
        <Link href="/products" className="closing-cta">
          Find Your Signature
        </Link>
        <span className="closing-monogram">
          M<span>A</span>
        </span>
      </section>

      <Footer />
    </main>
  );
}
