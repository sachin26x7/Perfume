"use client";

import { useState, type FormEvent } from "react";
import { apiFetch } from "@/services/api";
import type { CategoryRecord } from "@/services/types";
import styles from "./Admin.module.css";

export function CategoriesManager({
  initialCategories,
}: {
  initialCategories: CategoryRecord[];
}) {
  const [categories, setCategories] = useState<CategoryRecord[]>(initialCategories);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [displayOrder, setDisplayOrder] = useState("10");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ category?: CategoryRecord }>("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name, description, displayOrder: Number(displayOrder) }),
      });
      if (!res.ok || !res.data.category) {
        setError(res.data.error ?? "Unable to create category.");
        return;
      }
      setCategories((prev) => [...prev, res.data.category!]);
      setName("");
      setDescription("");
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (cat: CategoryRecord) => {
    const res = await apiFetch<{ category?: CategoryRecord }>(
      `/api/admin/categories/${cat.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: !cat.isActive }),
      },
    );
    if (res.ok && res.data.category) {
      setCategories((prev) =>
        prev.map((c) => (c.id === res.data.category!.id ? res.data.category! : c)),
      );
    }
  };

  const handleDelete = async (cat: CategoryRecord) => {
    if (!window.confirm(`Delete category ${cat.name}?`)) return;
    const res = await apiFetch(`/api/admin/categories/${cat.id}`, { method: "DELETE" });
    if (res.ok) {
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>TAXONOMY</p>
          <h1 className={styles.pageTitle}>Categories</h1>
        </div>
      </div>

      <div className={styles.panel} style={{ padding: "22px", marginBottom: "22px" }}>
        <h2 className={styles.panelTitle} style={{ marginBottom: "14px" }}>
          Add Olfactory Category
        </h2>
        <form onSubmit={handleCreate} className={styles.formGrid}>
          <div className={styles.field}>
            <label>Category Name</label>
            <input
              className={styles.input}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Haute Extrait"
            />
          </div>
          <div className={styles.field}>
            <label>Display Order</label>
            <input
              className={styles.input}
              type="number"
              value={displayOrder}
              onChange={(e) => setDisplayOrder(e.target.value)}
            />
          </div>
          <div className={`${styles.field} ${styles.fieldFull}`}>
            <label>Description</label>
            <input
              className={styles.input}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Concise editorial description"
            />
          </div>
          {error && <p className={styles.errorText}>{error}</p>}
          <div className={styles.fieldFull}>
            <button type="submit" className={styles.primaryBtn} disabled={busy}>
              {busy ? "Creating..." : "Create Category"}
            </button>
          </div>
        </form>
      </div>

      <div className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Slug</th>
                <th>Order</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <tr key={cat.id}>
                  <td>
                    <strong>{cat.name}</strong>
                    <div style={{ fontSize: "11px", color: "#9c9180" }}>{cat.description}</div>
                  </td>
                  <td>{cat.slug}</td>
                  <td>{cat.displayOrder}</td>
                  <td>
                    <span
                      className={`${styles.statusPill} ${
                        cat.isActive ? styles.statusOk : styles.statusDanger
                      }`}
                    >
                      {cat.isActive ? "Active" : "Hidden"}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ height: "32px" }}
                        onClick={() => handleToggle(cat)}
                      >
                        {cat.isActive ? "Hide" : "Enable"}
                      </button>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => handleDelete(cat)}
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
    </div>
  );
}
