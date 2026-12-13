"use client";

import { useState } from "react";
import type { PerfumeProduct } from "@/data/perfumes";
import { apiFetch } from "@/services/api";
import styles from "./Admin.module.css";

export function DiscountsManager({
  initialProducts,
}: {
  initialProducts: PerfumeProduct[];
}) {
  const [products, setProducts] = useState<PerfumeProduct[]>(initialProducts);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        discountType: "none" | "percentage" | "fixed";
        discountValue: string;
        saleEnabled: boolean;
        saleStart: string;
        saleEnd: string;
      }
    >
  >(() =>
    Object.fromEntries(
      initialProducts.map((p) => [
        p.id,
        {
          discountType: p.discountType || "none",
          discountValue: String(p.discountValue || 0),
          saleEnabled: Boolean(p.saleEnabled),
          saleStart: p.saleStart ? p.saleStart.slice(0, 16) : "",
          saleEnd: p.saleEnd ? p.saleEnd.slice(0, 16) : "",
        },
      ]),
    ),
  );

  const handleApply = async (product: PerfumeProduct) => {
    const draft = drafts[product.id];
    if (!draft) return;
    setBusyId(product.id);
    setError(null);
    try {
      const res = await apiFetch<{ product?: PerfumeProduct }>(
        `/api/admin/products/${product.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            discountType: draft.discountType,
            discountValue: Number(draft.discountValue || 0),
            saleEnabled: draft.saleEnabled,
            saleStart: draft.saleStart || null,
            saleEnd: draft.saleEnd || null,
          }),
        },
      );
      if (!res.ok || !res.data.product) {
        setError(res.data.error ?? "Unable to update discount.");
        return;
      }
      setProducts((prev) =>
        prev.map((p) => (p.id === res.data.product!.id ? res.data.product! : p)),
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>PROMOTIONS & SCHEDULED SALES</p>
          <h1 className={styles.pageTitle}>Discounts</h1>
        </div>
      </div>

      {error && <p className={styles.errorText} style={{ marginBottom: "12px" }}>{error}</p>}

      <div className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Fragrance</th>
                <th>Original</th>
                <th>Discount Type</th>
                <th>Value</th>
                <th>Schedule Window</th>
                <th>Active Sale</th>
                <th>Selling Price</th>
                <th>Save</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const d = drafts[p.id];
                return (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <div style={{ fontSize: "11px", color: "#9c9180" }}>{p.brand}</div>
                    </td>
                    <td>${p.originalPrice ?? p.price}</td>
                    <td>
                      <select
                        className={styles.select}
                        style={{ width: "125px", padding: "6px 8px" }}
                        value={d.discountType}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [p.id]: {
                              ...prev[p.id],
                              discountType: e.target.value as "none" | "percentage" | "fixed",
                            },
                          }))
                        }
                      >
                        <option value="none">None</option>
                        <option value="percentage">Percentage %</option>
                        <option value="fixed">Fixed $</option>
                      </select>
                    </td>
                    <td>
                      <input
                        className={styles.input}
                        type="number"
                        min={0}
                        style={{ width: "86px", padding: "6px 8px" }}
                        value={d.discountValue}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...prev[p.id], discountValue: e.target.value },
                          }))
                        }
                      />
                    </td>
                    <td>
                      <div style={{ display: "grid", gap: "4px" }}>
                        <input
                          className={styles.input}
                          type="datetime-local"
                          style={{ padding: "4px 6px", fontSize: "11px" }}
                          value={d.saleStart}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], saleStart: e.target.value },
                            }))
                          }
                        />
                        <input
                          className={styles.input}
                          type="datetime-local"
                          style={{ padding: "4px 6px", fontSize: "11px" }}
                          value={d.saleEnd}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], saleEnd: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={d.saleEnabled}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...prev[p.id], saleEnabled: e.target.checked },
                          }))
                        }
                      />
                    </td>
                    <td>
                      <strong style={{ color: "#e8ca8e" }}>${p.price}</strong>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ height: "32px" }}
                        disabled={busyId === p.id}
                        onClick={() => handleApply(p)}
                      >
                        {busyId === p.id ? "Saving..." : "Apply"}
                      </button>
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
