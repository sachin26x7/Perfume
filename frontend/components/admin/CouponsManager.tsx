"use client";

import { Download, Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { PerfumeCategory, PerfumeProduct } from "@/data/perfumes";
import type { CouponRecord, CouponRedemptionRecord } from "@/services/types";
import { apiFetch, downloadProtectedCsv } from "@/services/api";
import styles from "./Admin.module.css";

interface CouponFormState {
  id?: string;
  code: string;
  description: string;
  discountType: "percentage" | "fixed";
  discountValue: string;
  minOrderAmount: string;
  maxDiscountAmount: string;
  startsAt: string;
  expiresAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  firstOrderOnly: boolean;
  applicableProductIds: string[];
  applicableCategories: PerfumeCategory[];
  isActive: boolean;
}

function couponToForm(c?: CouponRecord): CouponFormState {
  if (!c) {
    return {
      code: "",
      description: "",
      discountType: "percentage",
      discountValue: "20",
      minOrderAmount: "0",
      maxDiscountAmount: "",
      startsAt: "",
      expiresAt: "",
      usageLimit: "",
      perCustomerLimit: "",
      firstOrderOnly: false,
      applicableProductIds: [],
      applicableCategories: [],
      isActive: true,
    };
  }
  return {
    id: c.id,
    code: c.code,
    description: c.description,
    discountType: c.discountType,
    discountValue: String(c.discountValue),
    minOrderAmount: String(c.minOrderAmount),
    maxDiscountAmount: c.maxDiscountAmount !== null ? String(c.maxDiscountAmount) : "",
    startsAt: c.startsAt ? c.startsAt.slice(0, 16) : "",
    expiresAt: c.expiresAt ? c.expiresAt.slice(0, 16) : "",
    usageLimit: c.usageLimit !== null ? String(c.usageLimit) : "",
    perCustomerLimit: c.perCustomerLimit !== null ? String(c.perCustomerLimit) : "",
    firstOrderOnly: c.firstOrderOnly,
    applicableProductIds: c.applicableProductIds,
    applicableCategories: c.applicableCategories,
    isActive: c.isActive,
  };
}

export function CouponsManager({
  initialCoupons,
  products,
  initialRedemptions = [],
}: {
  initialCoupons: CouponRecord[];
  products: PerfumeProduct[];
  initialRedemptions?: CouponRedemptionRecord[];
}) {
  const [coupons, setCoupons] = useState<CouponRecord[]>(initialCoupons);
  const [redemptions] = useState<CouponRedemptionRecord[]>(initialRedemptions);
  const [editing, setEditing] = useState<CouponFormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleDownloadRedemptionsCsv = async () => {
    await downloadProtectedCsv("redemptions", "maison-ambre-coupon-redemptions.csv");
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError(null);

    const payload = {
      code: editing.code.trim().toUpperCase(),
      description: editing.description,
      discountType: editing.discountType,
      discountValue: Number(editing.discountValue),
      minOrderAmount: Number(editing.minOrderAmount || 0),
      maxDiscountAmount: editing.maxDiscountAmount ? Number(editing.maxDiscountAmount) : null,
      startsAt: editing.startsAt ? new Date(editing.startsAt).toISOString() : null,
      expiresAt: editing.expiresAt ? new Date(editing.expiresAt).toISOString() : null,
      usageLimit: editing.usageLimit ? Number(editing.usageLimit) : null,
      perCustomerLimit: editing.perCustomerLimit ? Number(editing.perCustomerLimit) : null,
      firstOrderOnly: editing.firstOrderOnly,
      applicableProductIds: editing.applicableProductIds,
      applicableCategories: editing.applicableCategories,
      isActive: editing.isActive,
    };

    try {
      const isEdit = Boolean(editing.id);
      const res = await apiFetch<{ coupon?: CouponRecord; error?: string }>(
        isEdit ? `/api/admin/coupons/${editing.id}` : "/api/admin/coupons",
        {
          method: isEdit ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok || !res.data.coupon) {
        setError(res.data.error ?? "Unable to save coupon.");
        return;
      }
      if (isEdit) {
        setCoupons((prev) =>
          prev.map((c) => (c.id === res.data.coupon!.id ? res.data.coupon! : c)),
        );
      } else {
        setCoupons((prev) => [res.data.coupon!, ...prev]);
      }
      setEditing(null);
    } catch {
      setError("Network error while saving coupon.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (coupon: CouponRecord) => {
    const res = await apiFetch<{ coupon?: CouponRecord }>(
      `/api/admin/coupons/${coupon.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: !coupon.isActive }),
      },
    );
    if (res.ok && res.data.coupon) {
      setCoupons((prev) =>
        prev.map((c) => (c.id === res.data.coupon!.id ? res.data.coupon! : c)),
      );
    }
  };

  const handleDelete = async (coupon: CouponRecord) => {
    if (!window.confirm(`Delete coupon ${coupon.code}?`)) return;
    const res = await apiFetch(`/api/admin/coupons/${coupon.id}`, { method: "DELETE" });
    if (res.ok) {
      setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
    }
  };

  const toggleCategory = (cat: PerfumeCategory) => {
    if (!editing) return;
    const exists = editing.applicableCategories.includes(cat);
    setEditing({
      ...editing,
      applicableCategories: exists
        ? editing.applicableCategories.filter((c) => c !== cat)
        : [...editing.applicableCategories, cat],
    });
  };

  const toggleProductId = (id: string) => {
    if (!editing) return;
    const exists = editing.applicableProductIds.includes(id);
    setEditing({
      ...editing,
      applicableProductIds: exists
        ? editing.applicableProductIds.filter((pid) => pid !== id)
        : [...editing.applicableProductIds, id],
    });
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>PROMOTIONS</p>
          <h1 className={styles.pageTitle}>Coupons</h1>
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={() => {
            setError(null);
            setEditing(couponToForm());
          }}
        >
          <Plus size={15} /> Create Coupon
        </button>
      </div>

      <div className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Discount</th>
                <th>Min Order</th>
                <th>Max Cap</th>
                <th>Uses</th>
                <th>Expiry</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.code}</strong>
                    {c.firstOrderOnly && (
                      <div style={{ fontSize: "10px", color: "#b79c6b" }}>
                        First order only
                      </div>
                    )}
                  </td>
                  <td>
                    {c.discountType === "percentage"
                      ? `${c.discountValue}%`
                      : `€${c.discountValue}`}
                  </td>
                  <td>€{c.minOrderAmount}</td>
                  <td>{c.maxDiscountAmount ? `€${c.maxDiscountAmount}` : "—"}</td>
                  <td>
                    {c.usedCount}
                    {c.usageLimit ? ` / ${c.usageLimit}` : ""}
                  </td>
                  <td>
                    {c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : "No expiry"}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`${styles.statusPill} ${
                        c.isActive ? styles.statusOk : styles.statusDanger
                      }`}
                      style={{ background: "transparent" }}
                      onClick={() => handleToggle(c)}
                    >
                      {c.isActive ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ height: "32px", padding: "0 12px" }}
                        onClick={() => {
                          setError(null);
                          setEditing(couponToForm(c));
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => handleDelete(c)}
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

      <div className={styles.panel} style={{ marginTop: "24px" }}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>Coupon Redemption History</h2>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => void handleDownloadRedemptionsCsv()}
          >
            <Download size={14} /> Export Redemptions CSV
          </button>
        </div>
        <div className={styles.tableWrap}>
          {redemptions.length === 0 ? (
            <p style={{ padding: "20px", color: "#9c9180", fontSize: "13px" }}>
              No coupon redemptions recorded yet.
            </p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Discount</th>
                  <th>Order Total</th>
                  <th>State</th>
                  <th>Redeemed At</th>
                </tr>
              </thead>
              <tbody>
                {redemptions.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.couponCode}</strong>
                    </td>
                    <td>{r.orderNumber}</td>
                    <td>{r.customerEmail}</td>
                    <td>−${r.discountAmount}</td>
                    <td>${r.orderTotal}</td>
                    <td>
                      <span
                        className={`${styles.statusPill} ${
                          r.status === "reversed" ? styles.statusDanger : styles.statusOk
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td style={{ fontSize: "11px", color: "#9c9180" }}>
                      {new Date(r.redeemedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {editing && (
        <div
          className={styles.modalBackdrop}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
        >
          <form
            className={styles.modalCard}
            onPointerDown={(e) => e.stopPropagation()}
            onSubmit={handleSave}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "20px",
              }}
            >
              <h2 className={styles.panelTitle}>
                {editing.id ? `Edit ${editing.code}` : "New Coupon"}
              </h2>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setEditing(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label>Coupon Code</label>
                <input
                  className={styles.input}
                  required
                  value={editing.code}
                  onChange={(e) =>
                    setEditing({ ...editing, code: e.target.value.toUpperCase() })
                  }
                  placeholder="WELCOME20"
                />
              </div>

              <div className={styles.field}>
                <label>Discount Type</label>
                <select
                  className={styles.select}
                  value={editing.discountType}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      discountType: e.target.value as "percentage" | "fixed",
                    })
                  }
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (€)</option>
                </select>
              </div>

              <div className={styles.field}>
                <label>Discount Value</label>
                <input
                  className={styles.input}
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={editing.discountValue}
                  onChange={(e) =>
                    setEditing({ ...editing, discountValue: e.target.value })
                  }
                />
              </div>

              <div className={styles.field}>
                <label>Minimum Order (€)</label>
                <input
                  className={styles.input}
                  type="number"
                  min={0}
                  step="0.01"
                  value={editing.minOrderAmount}
                  onChange={(e) =>
                    setEditing({ ...editing, minOrderAmount: e.target.value })
                  }
                />
              </div>

              <div className={styles.field}>
                <label>Max Discount Cap (€, optional)</label>
                <input
                  className={styles.input}
                  type="number"
                  min={1}
                  step="0.01"
                  value={editing.maxDiscountAmount}
                  onChange={(e) =>
                    setEditing({ ...editing, maxDiscountAmount: e.target.value })
                  }
                />
              </div>

              <div className={styles.field}>
                <label>Total Usage Limit (optional)</label>
                <input
                  className={styles.input}
                  type="number"
                  min={1}
                  value={editing.usageLimit}
                  onChange={(e) =>
                    setEditing({ ...editing, usageLimit: e.target.value })
                  }
                />
              </div>

              <div className={styles.field}>
                <label>Per-Customer Limit (optional)</label>
                <input
                  className={styles.input}
                  type="number"
                  min={1}
                  value={editing.perCustomerLimit}
                  onChange={(e) =>
                    setEditing({ ...editing, perCustomerLimit: e.target.value })
                  }
                />
              </div>

              <div className={styles.field}>
                <label>Description</label>
                <input
                  className={styles.input}
                  value={editing.description}
                  onChange={(e) =>
                    setEditing({ ...editing, description: e.target.value })
                  }
                />
              </div>

              <div className={styles.field}>
                <label>Start Date (optional)</label>
                <input
                  className={styles.input}
                  type="datetime-local"
                  value={editing.startsAt}
                  onChange={(e) => setEditing({ ...editing, startsAt: e.target.value })}
                />
              </div>

              <div className={styles.field}>
                <label>Expiry Date (optional)</label>
                <input
                  className={styles.input}
                  type="datetime-local"
                  value={editing.expiresAt}
                  onChange={(e) => setEditing({ ...editing, expiresAt: e.target.value })}
                />
              </div>

              <div className={styles.fieldFull}>
                <label style={{ display: "block", fontSize: "11px", color: "#b79c6b", marginBottom: "8px" }}>
                  Restrict to Categories (leave empty for all)
                </label>
                <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                  {(["Men's", "Women's", "Unisex"] as PerfumeCategory[]).map((cat) => (
                    <label key={cat} style={{ display: "inline-flex", gap: "6px", fontSize: "12px" }}>
                      <input
                        type="checkbox"
                        checked={editing.applicableCategories.includes(cat)}
                        onChange={() => toggleCategory(cat)}
                      />
                      {cat}
                    </label>
                  ))}
                </div>
              </div>

              <div className={styles.fieldFull}>
                <label style={{ display: "block", fontSize: "11px", color: "#b79c6b", marginBottom: "8px" }}>
                  Restrict to Specific Fragrances (leave empty for all)
                </label>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
                    gap: "8px",
                    maxHeight: "140px",
                    overflowY: "auto",
                    padding: "10px",
                    border: "1px solid rgba(232,226,215,0.14)",
                    borderRadius: "4px",
                  }}
                >
                  {products.map((p) => (
                    <label
                      key={p.id}
                      style={{ display: "inline-flex", gap: "6px", fontSize: "11px" }}
                    >
                      <input
                        type="checkbox"
                        checked={editing.applicableProductIds.includes(p.id)}
                        onChange={() => toggleProductId(p.id)}
                      />
                      {p.brand} {p.name}
                    </label>
                  ))}
                </div>
              </div>

              <div className={styles.fieldFull} style={{ display: "flex", gap: "20px" }}>
                <label style={{ display: "inline-flex", gap: "8px", fontSize: "12px" }}>
                  <input
                    type="checkbox"
                    checked={editing.firstOrderOnly}
                    onChange={(e) =>
                      setEditing({ ...editing, firstOrderOnly: e.target.checked })
                    }
                  />
                  First-order customers only
                </label>
                <label style={{ display: "inline-flex", gap: "8px", fontSize: "12px" }}>
                  <input
                    type="checkbox"
                    checked={editing.isActive}
                    onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  />
                  Active
                </label>
              </div>
            </div>

            {error && (
              <p style={{ color: "#eb9d9d", fontSize: "12px", marginTop: "14px" }}>
                {error}
              </p>
            )}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "12px",
                marginTop: "22px",
              }}
            >
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button type="submit" className={styles.primaryBtn} disabled={busy}>
                {busy ? "Saving..." : "Save Coupon"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
