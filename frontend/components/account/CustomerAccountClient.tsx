"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Navbar } from "@/components/layout/Navbar";
import styles from "@/components/admin/Admin.module.css";
import { useCustomerAuth } from "@/context/AuthContext";
import { apiFetch } from "@/services/api";
import type { CustomerAddress, OrderRecord } from "@/services/types";

export function CustomerAccountShell({
  section,
}: {
  section: "overview" | "profile" | "orders" | "wishlist" | "addresses";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, wishlist, toggleWishlist, refreshUser, logoutCustomer } = useCustomerAuth();

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [addrForm, setAddrForm] = useState({
    label: "Residence",
    fullName: "",
    line1: "",
    city: "",
    state: "",
    postalCode: "",
    country: "France",
    phone: "",
    isDefault: true,
  });

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    setProfileName(user.name);
    setProfilePhone(user.phone || "");
    setAddrForm((prev) => ({ ...prev, fullName: prev.fullName || user.name }));

    void (async () => {
      const [ordRes, addrRes] = await Promise.all([
        apiFetch<{ orders: OrderRecord[] }>("/api/account/orders"),
        apiFetch<{ addresses: CustomerAddress[] }>("/api/account/addresses"),
      ]);
      if (ordRes.ok && Array.isArray(ordRes.data.orders)) setOrders(ordRes.data.orders);
      if (addrRes.ok && Array.isArray(addrRes.data.addresses)) setAddresses(addrRes.data.addresses);
    })();
  }, [user]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const res = await apiFetch("/api/account/profile", {
      method: "PATCH",
      body: JSON.stringify({ name: profileName, phone: profilePhone }),
    });
    if (!res.ok) {
      setError(res.data.error ?? "Unable to save profile.");
      return;
    }
    await refreshUser();
    setNotice("Profile details updated.");
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const res = await apiFetch<{ address?: CustomerAddress }>("/api/account/addresses", {
      method: "POST",
      body: JSON.stringify(addrForm),
    });
    if (!res.ok || !res.data.address) {
      setError(res.data.error ?? "Unable to save address.");
      return;
    }
    setAddresses((prev) => [res.data.address!, ...prev]);
    setAddrForm((prev) => ({ ...prev, line1: "", city: "", state: "", postalCode: "" }));
    setNotice("Address added.");
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await apiFetch(`/api/account/addresses/${id}`, { method: "DELETE" });
    if (res.ok) {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const handleSignOut = async () => {
    await logoutCustomer();
    router.push("/");
    router.refresh();
  };

  if (loading || !user) {
    return (
      <div style={{ minHeight: "100vh", background: "#0b0a08", color: "#e8e2d7" }}>
        <Navbar />
        <div style={{ padding: "140px 4vw", textAlign: "center", color: "#b79c6b" }}>
          Verifying client session...
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0b0a08", color: "#e8e2d7", colorScheme: "dark" }}>
      <Navbar />
      <main
        style={{
          maxWidth: "1200px",
          margin: "0 auto",
          padding: "clamp(100px, 12vw, 140px) clamp(18px, 4vw, 48px) 80px",
        }}
      >
        <div className={styles.pageHeader}>
          <div>
            <p className={styles.pageEyebrow}>CLIENT ACCOUNT</p>
            <h1 className={styles.pageTitle}>{user.name}</h1>
          </div>
          <button type="button" className={styles.secondaryBtn} onClick={handleSignOut}>
            Sign Out
          </button>
        </div>

        <div className={styles.toolbar} style={{ marginBottom: "28px" }}>
          {[
            { href: "/account", label: "Overview" },
            { href: "/account/profile", label: "Profile" },
            { href: "/account/orders", label: `Orders (${orders.length})` },
            { href: "/account/wishlist", label: `Wishlist (${wishlist.length})` },
            { href: "/account/addresses", label: `Addresses (${addresses.length})` },
          ].map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              className={pathname === tab.href ? styles.primaryBtn : styles.secondaryBtn}
            >
              {tab.label}
            </Link>
          ))}
        </div>

        {notice && <p className={styles.successText} style={{ marginBottom: "16px" }}>{notice}</p>}
        {error && <p className={styles.errorText} style={{ marginBottom: "16px" }}>{error}</p>}

        {section === "overview" && (
          <div className={styles.statsGrid}>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Registered Email</span>
              <strong style={{ fontSize: "15px", color: "#f2e8d7" }}>{user.email}</strong>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Acquisitions</span>
              <strong className={styles.statValue}>{orders.length}</strong>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Saved Residences</span>
              <strong className={styles.statValue}>{addresses.length}</strong>
            </div>
          </div>
        )}

        {section === "profile" && (
          <div className={styles.panel} style={{ padding: "24px" }}>
            <form onSubmit={handleSaveProfile} className={styles.formGrid}>
              <div className={styles.field}>
                <label htmlFor="profile-name">Full Name</label>
                <input
                  id="profile-name"
                  className={styles.input}
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="profile-phone">Phone Number</label>
                <input
                  id="profile-phone"
                  className={styles.input}
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="+33 6 00 00 00 00"
                />
              </div>
              <div className={`${styles.field} ${styles.fieldFull}`}>
                <label htmlFor="profile-email">Email Address</label>
                <input
                  id="profile-email"
                  className={styles.input}
                  value={user.email}
                  disabled
                />
              </div>
              <div className={styles.fieldFull}>
                <button type="submit" className={styles.primaryBtn}>
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        )}

        {(section === "orders" || section === "overview") && (
          <div className={styles.panel} style={{ marginTop: section === "overview" ? "20px" : "0" }}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Order Archive</h2>
            </div>
            <div className={styles.tableWrap}>
              {orders.length === 0 ? (
                <p style={{ padding: "24px", color: "#9c9180", fontSize: "13px" }}>
                  No acquisitions recorded yet. Explore the{" "}
                  <Link href="/products" style={{ color: "#e6c993", textDecoration: "underline" }}>
                    3D Collection
                  </Link>{" "}
                  to begin.
                </p>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Date</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Payment</th>
                      <th>Fulfillment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => (
                      <tr key={order.id}>
                        <td>{order.orderNumber}</td>
                        <td>{order.createdAt.slice(0, 10)}</td>
                        <td>{order.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")}</td>
                        <td>${order.total}</td>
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
        )}

        {section === "wishlist" && (
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Saved Wishlist</h2>
            </div>
            <div style={{ padding: "18px 20px", display: "grid", gap: "12px" }}>
              {wishlist.length === 0 ? (
                <p style={{ color: "#9c9180", fontSize: "13px" }}>
                  No fragrances saved yet. Explore the{" "}
                  <Link href="/products" style={{ color: "#e6c993", textDecoration: "underline" }}>
                    Collection
                  </Link>{" "}
                  to curate your wishlist.
                </p>
              ) : (
                wishlist.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "16px",
                      paddingBottom: "12px",
                      borderBottom: "1px solid rgba(232,226,215,0.1)",
                    }}
                  >
                    <div style={{ fontSize: "13px" }}>
                      <strong style={{ color: "#f3ead9" }}>
                        {item.brand} — {item.name}
                      </strong>
                      <div style={{ color: "#a89d8b", fontSize: "11px" }}>
                        {item.concentration} · ${item.price}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <Link href={`/products/${item.slug}`} className={styles.secondaryBtn}>
                        Inspect 3D
                      </Link>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => void toggleWishlist(item.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {section === "addresses" && (
          <div style={{ display: "grid", gap: "20px" }}>
            <div className={styles.panel} style={{ padding: "24px" }}>
              <h2 className={styles.panelTitle} style={{ marginBottom: "16px" }}>
                Add Shipping Address
              </h2>
              <form onSubmit={handleAddAddress} className={styles.formGrid}>
                <div className={styles.field}>
                  <label htmlFor="addr-label">Label</label>
                  <input
                    id="addr-label"
                    className={styles.input}
                    value={addrForm.label}
                    onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="addr-name">Recipient Name</label>
                  <input
                    id="addr-name"
                    className={styles.input}
                    required
                    value={addrForm.fullName}
                    onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                  />
                </div>
                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <label htmlFor="addr-line1">Street Address</label>
                  <input
                    id="addr-line1"
                    className={styles.input}
                    required
                    value={addrForm.line1}
                    onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="addr-city">City</label>
                  <input
                    id="addr-city"
                    className={styles.input}
                    required
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="addr-postal">Postal Code</label>
                  <input
                    id="addr-postal"
                    className={styles.input}
                    required
                    value={addrForm.postalCode}
                    onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="addr-country">Country</label>
                  <input
                    id="addr-country"
                    className={styles.input}
                    value={addrForm.country}
                    onChange={(e) => setAddrForm({ ...addrForm, country: e.target.value })}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="addr-phone">Phone</label>
                  <input
                    id="addr-phone"
                    className={styles.input}
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                  />
                </div>
                <div className={styles.fieldFull}>
                  <button type="submit" className={styles.primaryBtn}>
                    Save Address
                  </button>
                </div>
              </form>
            </div>

            <div className={styles.panel}>
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>Saved Addresses</h2>
              </div>
              <div style={{ padding: "18px 20px", display: "grid", gap: "12px" }}>
                {addresses.length === 0 ? (
                  <p style={{ color: "#9c9180", fontSize: "13px" }}>No saved addresses yet.</p>
                ) : (
                  addresses.map((addr) => (
                    <div
                      key={addr.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "16px",
                        paddingBottom: "12px",
                        borderBottom: "1px solid rgba(232,226,215,0.1)",
                      }}
                    >
                      <div style={{ fontSize: "13px", lineHeight: 1.55 }}>
                        <strong style={{ color: "#f3ead9" }}>
                          {addr.label} — {addr.fullName}
                        </strong>
                        <div style={{ color: "#a89d8b" }}>
                          {addr.line1}, {addr.city} {addr.postalCode}, {addr.country}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => handleDeleteAddress(addr.id)}
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
