"use client";

import type { CustomerSummary } from "@/services/types";
import styles from "./Admin.module.css";

export function CustomersManager({
  initialCustomers,
}: {
  initialCustomers: CustomerSummary[];
}) {
  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>CLIENTELE DIRECTORY</p>
          <h1 className={styles.pageTitle}>Customers</h1>
        </div>
      </div>

      <div className={styles.panel}>
        <div className={styles.tableWrap}>
          {initialCustomers.length === 0 ? (
            <p style={{ padding: "24px", color: "#9c9180", fontSize: "13px" }}>
              No registered client accounts yet.
            </p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Orders</th>
                  <th>Lifetime Spend</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {initialCustomers.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                    </td>
                    <td>{c.email}</td>
                    <td>{c.phone || "—"}</td>
                    <td>{c.orderCount}</td>
                    <td>${c.totalSpent}</td>
                    <td style={{ fontSize: "11px", color: "#9c9180" }}>
                      {c.createdAt.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
