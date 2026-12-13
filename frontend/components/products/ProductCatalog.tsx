"use client";

import dynamic from "next/dynamic";
import { useMemo, useRef, useState } from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { PERFUMES, type PerfumeProduct } from "@/data/perfumes";
import { ProductCard } from "./ProductCard";
import { ProductFilters, type CatalogFilterState } from "./ProductFilters";
import styles from "./ProductCatalog.module.css";

const Catalog3DCanvas = dynamic(
  () => import("@/components/3d/Catalog3DCanvas").then((mod) => mod.Catalog3DCanvas),
  { ssr: false },
);

const INITIAL_FILTERS: CatalogFilterState = {
  search: "",
  brand: "All",
  category: "All",
  concentration: "All",
  family: "All",
  maxPrice: 320,
  sort: "popular",
};

export function ProductCatalog({
  products = PERFUMES,
}: {
  products?: PerfumeProduct[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [filters, setFilters] = useState<CatalogFilterState>(INITIAL_FILTERS);

  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand))).sort(),
    [products],
  );

  const families = useMemo(() => {
    const tokens = new Set<string>();
    products.forEach((p) => {
      p.family.split("·").forEach((part) => tokens.add(part.trim()));
    });
    return Array.from(tokens).sort();
  }, [products]);

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    const list = products.filter((p) => {
      if (filters.brand !== "All" && p.brand !== filters.brand) return false;
      if (filters.category !== "All" && p.category !== filters.category) return false;
      if (filters.concentration !== "All" && p.concentration !== filters.concentration) {
        return false;
      }
      if (
        filters.family !== "All" &&
        !p.family.toLowerCase().includes(filters.family.toLowerCase())
      ) {
        return false;
      }
      if (p.price > filters.maxPrice) return false;

      if (query) {
        const haystack = [
          p.name,
          p.brand,
          p.family,
          p.concentration,
          p.notes.top,
          p.notes.middle,
          p.notes.base,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (filters.sort) {
        case "price-asc":
          return a.price - b.price;
        case "price-desc":
          return b.price - a.price;
        case "rated":
          return b.rating - a.rating || b.reviewCount - a.reviewCount;
        case "newest":
          return Number(b.isNewArrival) - Number(a.isNewArrival) || b.popularity - a.popularity;
        case "popular":
        default:
          return b.popularity - a.popularity;
      }
    });
  }, [filters, products]);

  return (
    <div className={styles.page} ref={containerRef}>
      <Navbar />

      <Catalog3DCanvas eventSource={containerRef} />

      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>THE FRAGRANCE COLLECTION</p>
          <h1>
            Sculpted <em>Signatures.</em>
          </h1>
        </div>
        <p className={styles.headerMeta}>
          Every fragrance below is presented as an interactive 3D flacon. Rotate any bottle
          to inspect its silhouette, or open a detail view to test its mist.
        </p>
      </header>

      <ProductFilters
        filters={filters}
        brands={brands}
        families={families}
        onChange={setFilters}
        onReset={() => setFilters(INITIAL_FILTERS)}
      />

      <div className={styles.resultsBar}>
        <span>
          {filtered.length} of {products.length} fragrances
        </span>
        <span>Drag any flacon to inspect</span>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyState}>
          <h2>No matching fragrances found.</h2>
          <p>Try adjusting your price range or clearing active filters.</p>
          <button
            type="button"
            className={styles.resetButton}
            onClick={() => setFilters(INITIAL_FILTERS)}
          >
            View All Fragrances
          </button>
        </div>
      ) : (
        <section className={styles.grid} aria-label="3D perfume catalog">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </section>
      )}

      <Footer />
    </div>
  );
}
