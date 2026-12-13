"use client";

import Link from "next/link";
import { useState } from "react";
import { ProductPreview3D } from "@/components/3d/ProductPreview3D";
import { useCart } from "@/components/store/CartProvider";
import type { PerfumeProduct } from "@/data/perfumes";
import styles from "./ProductCatalog.module.css";

interface ProductCardProps {
  product: PerfumeProduct;
}

export function ProductCard({ product }: ProductCardProps) {
  const [hovered, setHovered] = useState(false);
  const { addToCart } = useCart();

  return (
    <article
      className={styles.card}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className={styles.cardStage}>
        <ProductPreview3D product={product} hovered={hovered} />
      </div>

      <div className={styles.cardBody}>
        <p className={styles.brandLine}>
          {product.brand} · {product.concentration}
        </p>

        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>{product.name}</h2>
          <span className={styles.price}>
            {product.saleEnabled &&
            product.originalPrice &&
            product.price < product.originalPrice ? (
              <>
                <s style={{ opacity: 0.5, marginRight: "6px", fontSize: "12px" }}>
                  €{product.originalPrice}
                </s>
                €{product.price}
              </>
            ) : (
              `€${product.price}`
            )}
          </span>
        </div>

        <div className={styles.metaRow}>
          <span>{product.family}</span>
          <span>
            {product.stock <= 0
              ? "Out of stock"
              : `${product.rating.toFixed(1)} / 5 (${product.reviewCount.toLocaleString()})`}
          </span>
        </div>

        <div className={styles.cardActions}>
          <Link href={`/products/${product.slug}`} className={styles.viewDetailsLink}>
            View Details
          </Link>
          <button
            type="button"
            className={styles.quickAddBtn}
            disabled={product.stock <= 0}
            style={product.stock <= 0 ? { opacity: 0.45, cursor: "not-allowed" } : undefined}
            onClick={() => addToCart(product, 1, product.defaultSize)}
            aria-label={`Add ${product.brand} ${product.name} to bag`}
          >
            {product.stock <= 0 ? "Sold Out" : "Add to Bag"}
          </button>
        </div>
      </div>
    </article>
  );
}
