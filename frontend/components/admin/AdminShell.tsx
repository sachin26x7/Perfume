"use client";

import {
  BarChart3,
  Boxes,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Percent,
  PlusCircle,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { apiFetch } from "@/services/api";
import styles from "./Admin.module.css";

interface AdminShellProps {
  adminEmail: string;
  adminName: string;
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: "/admin/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/admin/products", label: "Products", Icon: Package },
  { href: "/admin/products/new", label: "Add Fragrance (3D)", Icon: PlusCircle },
  { href: "/admin/categories", label: "Categories", Icon: FolderTree },
  { href: "/admin/discounts", label: "Discounts & Sales", Icon: Percent },
  { href: "/admin/coupons", label: "Coupons", Icon: Tag },
  { href: "/admin/inventory", label: "Inventory", Icon: Boxes },
  { href: "/admin/orders", label: "Orders", Icon: ShoppingBag },
  { href: "/admin/customers", label: "Customers", Icon: Users },
  { href: "/admin/analytics", label: "Analytics & CSV", Icon: BarChart3 },
  { href: "/admin/security", label: "Security & 2FA", Icon: ShieldCheck },
  { href: "/admin/settings", label: "Settings", Icon: Settings },
];

export function AdminShell({ adminEmail, adminName, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await apiFetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <div className={styles.shell}>
      <aside className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ""}`}>
        <div className={styles.brandBlock}>
          <span className={styles.brandTitle}>MAISON AMBRE</span>
          <span className={styles.brandSub}>Atelier Administration</span>
        </div>

        <nav className={styles.nav} aria-label="Admin navigation">
          {NAV_ITEMS.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`${styles.navLink} ${active ? styles.navLinkActive : ""}`}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={16} strokeWidth={1.5} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <Link href="/" className={styles.secondaryBtn} style={{ justifyContent: "center" }}>
            View Storefront
          </Link>
          <div className={styles.adminMeta}>
            <div>{adminName}</div>
            <div>{adminEmail}</div>
          </div>
          <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <div className={styles.mainCol}>
        <header className={styles.mobileHeader}>
          <span className={styles.brandTitle}>MAISON AMBRE · ADMIN</span>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle admin menu"
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </header>

        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}
