"use client";

import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { apiFetch, downloadProtectedCsv } from "@/services/api";
import type { OrderDetailsRecord, OrderRecord } from "@/services/types";
import styles from "./Admin.module.css";

const STATUS_OPTIONS: OrderRecord["status"][] = [
  "pending",
  "confirmed",
  "dispatched",
  "delivered",
  "cancelled",
];

const PAYMENT_OPTIONS = ["pending", "paid", "refunded", "failed"];

export function OrdersManager({
  initialOrders,
  currencySymbol = "€",
}: {
  initialOrders: OrderRecord[];
  currencySymbol?: string;
}) {
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedOrder, setSelectedOrder] = useState<OrderDetailsRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customerEmail} ${o.customerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const handleInspectOrder = async (order: OrderRecord) => {
    setSelectedOrder({ ...order, statusHistory: [], paymentRecords: [] });
    setLoadingDetail(true);
    try {
      const res = await apiFetch<{ order?: OrderDetailsRecord }>(`/api/admin/orders/${order.id}`);
      if (res.ok && res.data.order) {
        setSelectedOrder(res.data.order);
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleStatusChange = async (
    orderId: string,
    patch: { status?: string; paymentStatus?: string },
  ) => {
    const res = await apiFetch<{ order?: OrderDetailsRecord }>(`/api/admin/orders/${orderId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    if (res.ok && res.data.order) {
      setOrders((prev) =>
        prev.map((o) => (o.id === res.data.order!.id ? res.data.order! : o)),
      );
      if (selectedOrder?.id === res.data.order.id) {
        setSelectedOrder(res.data.order);
      }
    }
  };

  const handleExportOrdersCsv = async () => {
    await downloadProtectedCsv("orders", "maison-ambre-orders.csv");
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>FULFILLMENT</p>
          <h1 className={styles.pageTitle}>Orders</h1>
        </div>
        <button type="button" className={styles.secondaryBtn} onClick={() => void handleExportOrdersCsv()}>
          <Download size={14} /> Export Orders CSV
        </button>
      </div>

      <div className={styles.toolbar}>
        <input
          type="search"
          className={styles.input}
          style={{ maxWidth: "320px" }}
          placeholder="Search order #, email, or customer..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          className={styles.select}
          style={{ maxWidth: "200px" }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.panel}>
        <div className={styles.tableWrap}>
          {filtered.length === 0 ? (
            <p style={{ padding: "24px 20px", color: "#9c9180", fontSize: "13px" }}>
              No matching orders found.
            </p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Coupon</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Fulfillment</th>
                  <th>Date</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.orderNumber}</strong>
                    </td>
                    <td>
                      <div>{o.customerName || "Client"}</div>
                      <div style={{ fontSize: "11px", color: "#9c9180" }}>
                        {o.customerEmail}
                      </div>
                    </td>
                    <td>{o.couponCode ?? "—"}</td>
                    <td>
                      {currencySymbol}
                      {o.total}
                    </td>
                    <td>
                      <select
                        className={styles.select}
                        style={{ width: "110px", padding: "6px 8px", fontSize: "11px" }}
                        value={o.paymentStatus || "paid"}
                        onChange={(e) =>
                          handleStatusChange(o.id, { paymentStatus: e.target.value })
                        }
                      >
                        {PAYMENT_OPTIONS.map((ps) => (
                          <option key={ps} value={ps}>
                            {ps}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className={styles.select}
                        style={{ width: "124px", padding: "6px 8px", fontSize: "11px" }}
                        value={o.status}
                        onChange={(e) =>
                          handleStatusChange(o.id, { status: e.target.value })
                        }
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ fontSize: "11px", color: "#9c9180" }}>
                      {new Date(o.createdAt).toLocaleString()}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ height: "32px", padding: "0 12px" }}
                        onClick={() => void handleInspectOrder(o)}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selectedOrder && (
        <div
          className={styles.modalBackdrop}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setSelectedOrder(null);
          }}
        >
          <div className={styles.modalCard} onPointerDown={(e) => e.stopPropagation()}>
            <h2 className={styles.panelTitle} style={{ marginBottom: "14px" }}>
              Order {selectedOrder.orderNumber}
            </h2>
            <p style={{ fontSize: "12px", color: "#b5ab9a", marginBottom: "6px" }}>
              Customer: {selectedOrder.customerName || "—"} ({selectedOrder.customerEmail})
            </p>
            <p style={{ fontSize: "12px", color: "#b5ab9a", marginBottom: "18px" }}>
              Shipping: {selectedOrder.shippingAddress || "—"}
            </p>

            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Fragrance</th>
                    <th>Size</th>
                    <th>Qty</th>
                    <th>Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrder.items.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        {item.brand} {item.name}
                      </td>
                      <td>{item.size} ml</td>
                      <td>{item.quantity}</td>
                      <td>
                        {currencySymbol}
                        {item.lineTotal}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: "18px", fontSize: "13px", textAlign: "right" }}>
              <div>
                Subtotal: {currencySymbol}
                {selectedOrder.subtotal}
              </div>
              {selectedOrder.discountAmount > 0 && (
                <div style={{ color: "#c9a66b" }}>
                  Discount ({selectedOrder.couponCode}): −{currencySymbol}
                  {selectedOrder.discountAmount}
                </div>
              )}
              <div style={{ fontSize: "16px", marginTop: "6px" }}>
                <strong>
                  Total: {currencySymbol}
                  {selectedOrder.total}
                </strong>
              </div>
            </div>

            <div style={{ marginTop: "22px", borderTop: "1px solid rgba(232,226,215,0.12)", paddingTop: "16px", display: "grid", gap: "16px" }}>
              <div>
                <p className={styles.pageEyebrow}>PAYMENT RECORDS</p>
                {loadingDetail && selectedOrder.paymentRecords.length === 0 ? (
                  <p style={{ fontSize: "12px", color: "#9c9180" }}>Loading payment ledger...</p>
                ) : selectedOrder.paymentRecords.length === 0 ? (
                  <p style={{ fontSize: "12px", color: "#9c9180" }}>No payment records found.</p>
                ) : (
                  <div style={{ display: "grid", gap: "8px", fontSize: "12px" }}>
                    {selectedOrder.paymentRecords.map((pr) => (
                      <div key={pr.id} style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", color: "#d8cfc0" }}>
                        <span>
                          <strong>{pr.transactionRef}</strong> · {pr.paymentMethod}
                        </span>
                        <span>
                          {currencySymbol}
                          {pr.amount} ({pr.status}) · {new Date(pr.recordedAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className={styles.pageEyebrow}>ORDER STATUS HISTORY</p>
                {loadingDetail && selectedOrder.statusHistory.length === 0 ? (
                  <p style={{ fontSize: "12px", color: "#9c9180" }}>Loading status timeline...</p>
                ) : selectedOrder.statusHistory.length === 0 ? (
                  <p style={{ fontSize: "12px", color: "#9c9180" }}>No status history recorded.</p>
                ) : (
                  <div style={{ display: "grid", gap: "8px", fontSize: "12px" }}>
                    {selectedOrder.statusHistory.map((h) => (
                      <div key={h.id} style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", color: "#c9bfb0" }}>
                        <span>
                          <strong>{h.previousStatus ? `${h.previousStatus} → ${h.nextStatus}` : h.nextStatus}</strong>
                          {h.note ? ` · ${h.note}` : ""}
                        </span>
                        <span style={{ color: "#9c9180" }}>
                          {h.changedByName} · {new Date(h.changedAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: "20px", textAlign: "right" }}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setSelectedOrder(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
