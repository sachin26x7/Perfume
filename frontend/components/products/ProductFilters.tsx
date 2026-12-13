"use client";

import { Search } from "lucide-react";
import type { PerfumeCategory, PerfumeConcentration } from "@/data/perfumes";
import styles from "./ProductCatalog.module.css";

export type SortOption =
  | "popular"
  | "rated"
  | "newest"
  | "price-asc"
  | "price-desc";

export interface CatalogFilterState {
  search: string;
  brand: string;
  category: "All" | PerfumeCategory;
  concentration: "All" | PerfumeConcentration;
  family: string;
  maxPrice: number;
  sort: SortOption;
}

interface ProductFiltersProps {
  filters: CatalogFilterState;
  brands: string[];
  families: string[];
  onChange: (next: CatalogFilterState) => void;
  onReset: () => void;
}

const CATEGORIES: Array<"All" | PerfumeCategory> = [
  "All",
  "Men's",
  "Women's",
  "Unisex",
];

const CONCENTRATIONS: Array<"All" | PerfumeConcentration> = [
  "All",
  "Eau de Parfum",
  "Eau de Toilette",
  "Eau de Cologne",
  "Parfum",
];

export function ProductFilters({
  filters,
  brands,
  families,
  onChange,
  onReset,
}: ProductFiltersProps) {
  const update = <K extends keyof CatalogFilterState>(
    key: K,
    value: CatalogFilterState[K],
  ) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <section className={styles.filtersShell} aria-label="Catalog search and filters">
      <div className={styles.searchRow}>
        <label className={styles.searchBox}>
          <Search size={15} strokeWidth={1.5} />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => update("search", e.target.value)}
            placeholder="Search brand, fragrance, or note..."
            aria-label="Search perfumes"
          />
        </label>

        <select
          className={styles.selectField}
          value={filters.brand}
          onChange={(e) => update("brand", e.target.value)}
          aria-label="Filter by brand"
        >
          <option value="All">All Houses</option>
          {brands.map((brand) => (
            <option key={brand} value={brand}>
              {brand}
            </option>
          ))}
        </select>

        <select
          className={styles.selectField}
          value={filters.concentration}
          onChange={(e) =>
            update("concentration", e.target.value as CatalogFilterState["concentration"])
          }
          aria-label="Filter by concentration"
        >
          {CONCENTRATIONS.map((c) => (
            <option key={c} value={c}>
              {c === "All" ? "All Concentrations" : c}
            </option>
          ))}
        </select>

        <select
          className={styles.selectField}
          value={filters.family}
          onChange={(e) => update("family", e.target.value)}
          aria-label="Filter by fragrance family"
        >
          <option value="All">All Families</option>
          {families.map((fam) => (
            <option key={fam} value={fam}>
              {fam}
            </option>
          ))}
        </select>

        <select
          className={styles.selectField}
          value={filters.sort}
          onChange={(e) => update("sort", e.target.value as SortOption)}
          aria-label="Sort perfumes"
        >
          <option value="popular">Most Popular</option>
          <option value="rated">Highest Rated</option>
          <option value="newest">New Arrivals</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
        </select>

        <button type="button" className={styles.resetButton} onClick={onReset}>
          Reset
        </button>
      </div>

      <div className={styles.subFilterRow}>
        <div className={styles.pillGroup} role="group" aria-label="Filter by category">
          {CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className={`${styles.pill} ${
                filters.category === category ? styles.pillActive : ""
              }`}
              onClick={() => update("category", category)}
            >
              {category === "All" ? "All Fragrances" : category}
            </button>
          ))}
        </div>

        <label className={styles.priceControl}>
          <span>Up to €{filters.maxPrice}</span>
          <input
            type="range"
            min={100}
            max={320}
            step={5}
            value={filters.maxPrice}
            onChange={(e) => update("maxPrice", Number(e.target.value))}
          />
        </label>
      </div>
    </section>
  );
}
