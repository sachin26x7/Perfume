import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import styles from "@/components/admin/Admin.module.css";
import { AdminShell } from "@/components/admin/AdminShell";
import { getSessionAdmin, getSessionCustomer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await getSessionAdmin();
  if (admin) {
    return (
      <AdminShell adminEmail={admin.email} adminName={admin.name}>
        {children}
      </AdminShell>
    );
  }

  // If a signed-in normal customer visits an admin route directly, deny access explicitly
  const customer = await getSessionCustomer();
  if (customer) {
    return (
      <div className={styles.loginWrap}>
        <div className={styles.loginCard} style={{ textAlign: "center" }}>
          <p className={styles.pageEyebrow}>HTTP 403 · ACCESS DENIED</p>
          <h1 className={styles.pageTitle} style={{ fontSize: "34px", marginBottom: "12px" }}>
            Administrator Access Required
          </h1>
          <p style={{ color: "#9c9180", fontSize: "13px", lineHeight: 1.6, marginBottom: "22px" }}>
            Your current session belongs to a client account ({customer.email}) and does not have administrative authorization.
          </p>
          <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/" className={styles.primaryBtn}>
              Return to Storefront
            </Link>
            <Link href="/admin/login" className={styles.secondaryBtn}>
              Admin Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  redirect("/admin/login");
}
