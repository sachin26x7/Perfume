import Link from "next/link";
import styles from "@/components/admin/Admin.module.css";
import { fetchAdminOverviewServer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const stats = await fetchAdminOverviewServer();
  if (!stats) {
    return (
      <div className={styles.panel} style={{ padding: "24px" }}>
        <p style={{ color: "#eb9d9d" }}>
          Unable to load overview from backend service. Verify backend is running on port 4000.
        </p>
      </div>
    );
  }

  const sym = stats.currencySymbol ?? "$";

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>STORE OVERVIEW & ANALYTICS</p>
          <h1 className={styles.pageTitle}>Dashboard</h1>
        </div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Link href="/admin/products/new" className={styles.primaryBtn}>
            Add Fragrance (3D)
          </Link>
          <Link href="/admin/analytics" className={styles.secondaryBtn}>
            Analytics & CSV
          </Link>
        </div>
      </div>

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Total Net Revenue</span>
          <strong className={styles.statValue}>
            {sym}
            {stats.totalRevenue}
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Average Order Value</span>
          <strong className={styles.statValue}>
            {sym}
            {stats.averageOrderValue ?? 0}
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Total Orders (Pending)</span>
          <strong className={styles.statValue}>
            {stats.totalOrders} ({stats.pendingOrders})
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Discounts Granted</span>
          <strong className={styles.statValue}>
            {sym}
            {stats.totalDiscountsGranted ?? 0}
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Products (Active / Total)</span>
          <strong className={styles.statValue}>
            {stats.activeProducts} / {stats.totalProducts}
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Registered Customers</span>
          <strong className={styles.statValue}>{stats.totalCustomers}</strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Active Coupons / Sales</span>
          <strong className={styles.statValue}>
            {stats.activeCoupons} / {stats.activeDiscounts}
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>
            Low-Stock (≤ {stats.lowStockThreshold}) / Out
          </span>
          <strong className={styles.statValue}>
            {stats.lowStockProducts} / {stats.outOfStockProducts}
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
            <h2 className={styles.panelTitle}>Revenue by Category</h2>
          </div>
          <div className={styles.tableWrap}>
            {!stats.revenueByCategory?.length ? (
              <p style={{ padding: "20px", color: "#9c9180", fontSize: "13px" }}>
                No completed category sales yet.
              </p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Units Sold</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.revenueByCategory.map((c) => (
                    <tr key={c.category}>
                      <td>{c.category}</td>
                      <td>{c.units}</td>
                      <td>
                        {sym}
                        {c.revenue}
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
            <h2 className={styles.panelTitle}>Top Selling Fragrances</h2>
          </div>
          <div className={styles.tableWrap}>
            {!stats.topSellingProducts?.length ? (
              <p style={{ padding: "20px", color: "#9c9180", fontSize: "13px" }}>
                No fragrance acquisitions recorded yet.
              </p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Fragrance</th>
                    <th>Units</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topSellingProducts.map((item) => (
                    <tr key={item.productId}>
                      <td>
                        <strong>{item.brand}</strong> · {item.name}
                      </td>
                      <td>{item.units}</td>
                      <td>
                        {sym}
                        {item.revenue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <div className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>Recent Orders</h2>
          <Link href="/admin/orders" className={styles.secondaryBtn}>
            View All Orders
          </Link>
        </div>

        <div className={styles.tableWrap}>
          {stats.recentOrders.length === 0 ? (
            <p style={{ padding: "24px 20px", color: "#9c9180", fontSize: "13px" }}>
              No orders recorded yet. Orders submitted at storefront checkout appear here.
            </p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Coupon</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.orderNumber}</td>
                    <td>{order.customerEmail}</td>
                    <td>{order.items.reduce((s, i) => s + i.quantity, 0)}</td>
                    <td>{order.couponCode ?? "—"}</td>
                    <td>
                      {sym}
                      {order.total}
                    </td>
                    <td>
                      <span className={styles.statusPill}>{order.paymentStatus}</span>
                    </td>
                    <td>
                      <span className={styles.statusPill}>{order.status}</span>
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
