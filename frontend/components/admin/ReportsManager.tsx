"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { apiFetch, downloadProtectedCsv } from "@/services/api";
import type { SalesReport } from "@/services/types";
import styles from "./Admin.module.css";

export function ReportsManager({ initialReport }: { initialReport: SalesReport }) {
  const [report, setReport] = useState<SalesReport>(initialReport);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(false);

  const sym = report.currencySymbol ?? "$";

  const handleFilter = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set("startDate", startDate);
      if (endDate) qs.set("endDate", endDate);
      const res = await apiFetch<SalesReport>(
        `/api/admin/reports${qs.toString() ? `?${qs.toString()}` : ""}`,
      );
      if (res.ok && res.data.dailySales) {
        setReport(res.data);
      }
    } finally {
      setLoading(false);
    }
  };

  const downloadCsv = async (type: "orders" | "sales" | "inventory" | "redemptions") => {
    const params: Record<string, string> = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    await downloadProtectedCsv(type, `maison-ambre-${type}.csv`, params);
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>REVENUE ANALYTICS & EXPORTS</p>
          <h1 className={styles.pageTitle}>Sales Reports</h1>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className={styles.primaryBtn} onClick={() => void downloadCsv("orders")}>
            <Download size={14} /> Orders CSV
          </button>
          <button type="button" className={styles.secondaryBtn} onClick={() => void downloadCsv("sales")}>
            <Download size={14} /> Daily Sales CSV
          </button>
          <button type="button" className={styles.secondaryBtn} onClick={() => void downloadCsv("inventory")}>
            <Download size={14} /> Inventory CSV
          </button>
          <button type="button" className={styles.secondaryBtn} onClick={() => void downloadCsv("redemptions")}>
            <Download size={14} /> Coupon Redemptions CSV
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.field} style={{ width: "180px" }}>
          <label>From Date</label>
          <input
            type="date"
            className={styles.input}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
        <div className={styles.field} style={{ width: "180px" }}>
          <label>To Date</label>
          <input
            type="date"
            className={styles.input}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={styles.secondaryBtn}
          style={{ alignSelf: "flex-end", height: "41px" }}
          disabled={loading}
          onClick={() => void handleFilter()}
        >
          {loading ? "Refreshing..." : "Apply Range"}
        </button>
      </div>

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Completed Orders</span>
          <strong className={styles.statValue}>{report.orderCount}</strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Gross Subtotal</span>
          <strong className={styles.statValue}>
            {sym}
            {report.grossSubtotal}
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Coupon Discounts</span>
          <strong className={styles.statValue}>
            {sym}
            {report.discountTotal}
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Net Revenue (AOV {sym}{report.averageOrderValue})</span>
          <strong className={styles.statValue}>
            {sym}
            {report.netRevenue}
          </strong>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "20px",
          marginBottom: "24px",
        }}
      >
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Daily Sales Ledger</h2>
          </div>
          <div className={styles.tableWrap}>
            {report.dailySales.length === 0 ? (
              <p style={{ padding: "20px", color: "#9c9180", fontSize: "13px" }}>
                No sales recorded in the selected date window.
              </p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Orders</th>
                    <th>Discounts</th>
                    <th>Net Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {report.dailySales.map((d) => (
                    <tr key={d.date}>
                      <td>{d.date}</td>
                      <td>{d.orders}</td>
                      <td>
                        {sym}
                        {d.discounts}
                      </td>
                      <td>
                        <strong>
                          {sym}
                          {d.revenue}
                        </strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Top Fragrances by Revenue</h2>
          </div>
          <div className={styles.tableWrap}>
            {report.topSellingProducts.length === 0 ? (
              <p style={{ padding: "20px", color: "#9c9180", fontSize: "13px" }}>
                No fragrance sales data available yet.
              </p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Fragrance</th>
                    <th>Category</th>
                    <th>Units</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {report.topSellingProducts.map((p) => (
                    <tr key={p.productId}>
                      <td>
                        <strong>{p.brand}</strong> · {p.name}
                      </td>
                      <td>{p.category}</td>
                      <td>{p.units}</td>
                      <td>
                        {sym}
                        {p.revenue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
