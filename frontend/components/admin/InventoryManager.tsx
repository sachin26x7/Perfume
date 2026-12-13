"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { PerfumeProduct } from "@/data/perfumes";
import { apiFetch } from "@/services/api";
import styles from "./Admin.module.css";

export function InventoryManager({
  initialProducts,
  lowStockThreshold,
}: {
  initialProducts: PerfumeProduct[];
  lowStockThreshold: number;
}) {
  const router = useRouter();
  const [products, setProducts] = useState<PerfumeProduct[]>(initialProducts);
  const [filter, setFilter] = useState<"all" | "low" | "out">("all");
  const [draftStock, setDraftStock] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const visible = useMemo(() => {
    if (filter === "low") {
      return products.filter((p) => p.stock > 0 && p.stock <= lowStockThreshold);
    }
    if (filter === "out") {
      return products.filter((p) => p.stock <= 0);
    }
    return products;
  }, [products, filter, lowStockThreshold]);

  const updateStock = async (product: PerfumeProduct, nextStock: number) => {
    setError(null);
    const safeStock = Math.max(0, Math.floor(nextStock));
    const res = await apiFetch<{ product?: PerfumeProduct; error?: string }>(
      `/api/admin/products/${product.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ stock: safeStock }),
      },
    );
    if (!res.ok || !res.data.product) {
      setError(res.data.error ?? "Unable to update stock.");
      return;
    }
    setProducts((prev) =>
      prev.map((p) => (p.id === res.data.product!.id ? res.data.product! : p)),
    );
    setDraftStock((prev) => ({ ...prev, [product.id]: String(res.data.product!.stock) }));
    router.refresh();
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>STOCK CONTROL</p>
          <h1 className={styles.pageTitle}>Inventory</h1>
        </div>
      </div>

      <div className={styles.toolbar}>
        <button
          type="button"
          className={filter === "all" ? styles.primaryBtn : styles.secondaryBtn}
          onClick={() => setFilter("all")}
        >
          All ({products.length})
        </button>
        <button
          type="button"
          className={filter === "low" ? styles.primaryBtn : styles.secondaryBtn}
          onClick={() => setFilter("low")}
        >
          Low Stock (≤ {lowStockThreshold})
        </button>
        <button
          type="button"
          className={filter === "out" ? styles.primaryBtn : styles.secondaryBtn}
          onClick={() => setFilter("out")}
        >
          Out of Stock
        </button>
      </div>

      {error && (
        <p style={{ color: "#eb9d9d", fontSize: "12px", marginBottom: "14px" }}>{error}</p>
      )}

      <div className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>Current Stock</th>
                <th>Availability</th>
                <th>Quick Adjust</th>
                <th>Set Exact Stock</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const draftVal = draftStock[p.id] ?? String(p.stock);
                const stateLabel =
                  p.stock <= 0
                    ? "Out of Stock"
                    : p.stock <= lowStockThreshold
                      ? "Low Stock"
                      : "In Stock";

                return (
                  <tr key={p.id}>
                    <td>{p.sku ?? "—"}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{p.name}</div>
                      <div style={{ fontSize: "11px", color: "#9c9180" }}>{p.brand}</div>
                    </td>
                    <td>
                      <strong>{p.stock}</strong>
                    </td>
                    <td>
                      <span
                        className={`${styles.statusPill} ${
                          p.stock <= 0 ? styles.statusDanger : styles.statusOk
                        }`}
                      >
                        {stateLabel}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ height: "30px", padding: "0 10px" }}
                          onClick={() => updateStock(p, p.stock - 1)}
                        >
                          −1
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ height: "30px", padding: "0 10px" }}
                          onClick={() => updateStock(p, p.stock + 1)}
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ height: "30px", padding: "0 10px" }}
                          onClick={() => updateStock(p, p.stock + 5)}
                        >
                          +5
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          style={{ height: "30px" }}
                          onClick={() => updateStock(p, 0)}
                        >
                          Mark Out
                        </button>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <input
                          type="number"
                          min={0}
                          className={styles.input}
                          style={{ width: "84px", padding: "6px 8px" }}
                          value={draftVal}
                          onChange={(e) =>
                            setDraftStock((prev) => ({
                              ...prev,
                              [p.id]: e.target.value,
                            }))
                          }
                        />
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ height: "32px", padding: "0 12px" }}
                          onClick={() => updateStock(p, Number(draftVal))}
                        >
                          Update
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
