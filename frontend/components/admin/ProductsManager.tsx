"use client";

import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { PerfumeProduct } from "@/data/perfumes";
import { apiFetch } from "@/services/api";
import type { CategoryRecord } from "@/services/types";
import { ProductEditor3D } from "./ProductEditor3D";
import styles from "./Admin.module.css";

interface ProductsManagerProps {
  initialProducts: PerfumeProduct[];
  availableModels: string[];
  categories: CategoryRecord[];
}

export function ProductsManager({
  initialProducts,
  availableModels,
  categories,
}: ProductsManagerProps) {
  const router = useRouter();
  const [products, setProducts] = useState<PerfumeProduct[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [editingProduct, setEditingProduct] = useState<PerfumeProduct | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name, p.brand, p.sku ?? "", p.category, p.family, p.modelType ?? "GLB"]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [products, search]);

  const handleToggleActive = async (product: PerfumeProduct) => {
    const res = await apiFetch<{ product?: PerfumeProduct }>(
      `/api/admin/products/${product.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: product.isActive === false }),
      },
    );
    if (res.ok && res.data.product) {
      setProducts((prev) =>
        prev.map((p) => (p.id === res.data.product!.id ? res.data.product! : p)),
      );
      router.refresh();
    }
  };

  const handleTogglePublish = async (product: PerfumeProduct) => {
    const res = await apiFetch<{ product?: PerfumeProduct }>(
      `/api/admin/products/${product.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isPublished: product.isPublished === false }),
      },
    );
    if (res.ok && res.data.product) {
      setProducts((prev) =>
        prev.map((p) => (p.id === res.data.product!.id ? res.data.product! : p)),
      );
      router.refresh();
    }
  };

  const handleDelete = async (product: PerfumeProduct) => {
    if (!window.confirm(`Delete ${product.brand} ${product.name}?`)) return;
    const res = await apiFetch(`/api/admin/products/${product.id}`, { method: "DELETE" });
    if (res.ok) {
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      router.refresh();
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>CATALOG, PRICING & 3D MODELS</p>
          <h1 className={styles.pageTitle}>Products</h1>
        </div>
        <Link href="/admin/products/new" className={styles.primaryBtn}>
          <Plus size={15} /> Add New Perfume
        </Link>
      </div>

      <div className={styles.toolbar}>
        <input
          className={styles.input}
          style={{ maxWidth: "340px" }}
          placeholder="Search fragrance, brand, SKU, or 3D mode..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Fragrance</th>
                <th>Category</th>
                <th>3D Mode</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Visibility</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <div style={{ fontSize: "11px", color: "#9c9180" }}>
                      {p.brand} · {p.sku}
                    </div>
                  </td>
                  <td>{p.category}</td>
                  <td>
                    <span className={styles.statusPill}>
                      {p.modelType || "GLB"}
                    </span>
                  </td>
                  <td>
                    <strong>${p.price}</strong>
                    {p.saleEnabled && p.originalPrice && p.originalPrice > p.price && (
                      <span
                        style={{
                          marginLeft: "6px",
                          fontSize: "11px",
                          color: "#9c9180",
                          textDecoration: "line-through",
                        }}
                      >
                        ${p.originalPrice}
                      </span>
                    )}
                  </td>
                  <td>{p.stock}</td>
                  <td>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      <span
                        className={`${styles.statusPill} ${
                          p.isPublished === false ? styles.statusDanger : styles.statusOk
                        }`}
                      >
                        {p.isPublished === false ? "Draft" : "Published"}
                      </span>
                      <span
                        className={`${styles.statusPill} ${
                          p.isActive === false ? styles.statusDanger : styles.statusOk
                        }`}
                      >
                        {p.isActive === false ? "Inactive" : "Active"}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ height: "32px" }}
                        onClick={() => setEditingProduct(p)}
                      >
                        Edit & 3D Preview
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ height: "32px" }}
                        onClick={() => handleTogglePublish(p)}
                      >
                        {p.isPublished === false ? "Publish" : "Unpublish"}
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ height: "32px" }}
                        onClick={() => handleToggleActive(p)}
                      >
                        {p.isActive === false ? "Activate" : "Deactivate"}
                      </button>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => handleDelete(p)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editingProduct && (
        <div
          className={styles.modalBackdrop}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setEditingProduct(null);
          }}
        >
          <div
            className={styles.modalCard}
            style={{ width: "min(1220px, 96vw)" }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className={styles.panelHeader} style={{ padding: "0 0 16px", marginBottom: "18px" }}>
              <h2 className={styles.panelTitle}>
                Edit {editingProduct.brand} {editingProduct.name}
              </h2>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setEditingProduct(null)}
              >
                <X size={15} /> Close
              </button>
            </div>

            <ProductEditor3D
              initialProduct={editingProduct}
              availableModels={availableModels}
              categories={categories}
              onSaved={(updated) => {
                setProducts((prev) =>
                  prev.map((item) => (item.id === updated.id ? updated : item)),
                );
                setEditingProduct(null);
                router.refresh();
              }}
              onCancel={() => setEditingProduct(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
