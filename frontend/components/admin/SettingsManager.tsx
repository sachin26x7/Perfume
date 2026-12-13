"use client";

import { useState, type FormEvent } from "react";
import { apiFetch } from "@/services/api";
import type { StoreSettings } from "@/services/types";
import styles from "./Admin.module.css";

export function SettingsManager({
  initialSettings,
}: {
  initialSettings: StoreSettings;
}) {
  const [storeName, setStoreName] = useState(initialSettings.storeName ?? "MAISON AMBRE");
  const [currencyCode, setCurrencyCode] = useState(initialSettings.currencyCode ?? "USD");
  const [currencySymbol, setCurrencySymbol] = useState(initialSettings.currencySymbol ?? "$");
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(initialSettings.lowStockThreshold ?? 5),
  );
  const [tagline, setTagline] = useState(
    initialSettings.storefrontTagline ?? "THE ART OF FRAGRANCE",
  );
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      const res = await apiFetch("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          storeName,
          currencyCode,
          currencySymbol,
          lowStockThreshold: Number(lowStockThreshold),
          storefrontTagline: tagline,
        }),
      });
      if (res.ok) setSaved(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>CONFIGURATION</p>
          <h1 className={styles.pageTitle}>Store Settings</h1>
        </div>
      </div>

      <form className={styles.panel} style={{ padding: "24px" }} onSubmit={handleSave}>
        <div className={styles.formGrid}>
          <div className={styles.field}>
            <label>Store Name</label>
            <input
              className={styles.input}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label>Storefront Tagline</label>
            <input
              className={styles.input}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label>Currency Code</label>
            <input
              className={styles.input}
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label>Currency Symbol</label>
            <input
              className={styles.input}
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label>Low-Stock Alert Threshold</label>
            <input
              className={styles.input}
              type="number"
              min={1}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
            />
          </div>
        </div>

        <div style={{ marginTop: "22px", display: "flex", alignItems: "center", gap: "16px" }}>
          <button type="submit" className={styles.primaryBtn} disabled={busy}>
            {busy ? "Saving..." : "Save Settings"}
          </button>
          {saved && (
            <span style={{ color: "#a4dfb3", fontSize: "12px" }}>Settings saved.</span>
          )}
        </div>
      </form>
    </div>
  );
}
