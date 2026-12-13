import { cookies } from "next/headers";
import { cache } from "react";
import { PERFUMES, type PerfumeProduct } from "@/data/perfumes";
import { apiFetch, SERVER_BACKEND_URL } from "./api";
import type {
  AdminOverview,
  AdminSecurityOverview,
  AuthUser,
  CategoryRecord,
  CouponRecord,
  CouponRedemptionRecord,
  CustomerSummary,
  OrderRecord,
  SalesReport,
  StoreSettings,
} from "./types";

function mergeCookieHeader(baseHeader: string, setCookieHeaders: string[]): string {
  const map = new Map<string, string>();
  for (const part of baseHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
  }
  for (const sc of setCookieHeaders) {
    const kv = sc.split(";")[0];
    const idx = kv.indexOf("=");
    if (idx <= 0) continue;
    const k = kv.slice(0, idx).trim();
    const v = kv.slice(idx + 1).trim();
    if (!v) map.delete(k);
    else map.set(k, v);
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function getRawCookieHeader(): Promise<string> {
  const store = await cookies();
  return store
    .getAll()
    .map((c) => `${encodeURIComponent(c.name)}=${encodeURIComponent(c.value)}`)
    .join("; ");
}

async function performServerRefresh(
  cookieHeader: string,
  refreshPath: "/api/admin/auth/refresh" | "/api/auth/refresh",
): Promise<{ cookieHeader: string; data: { authenticated?: boolean; admin?: AuthUser | null; user?: AuthUser | null } } | null> {
  try {
    const csrfRes = await fetch(`${SERVER_BACKEND_URL}/api/auth/csrf`, {
      method: "GET",
      headers: { cookie: cookieHeader },
      cache: "no-store",
    });
    const csrfJson = (await csrfRes.json().catch(() => ({}))) as { csrfToken?: string };
    const csrfCookies =
      typeof csrfRes.headers.getSetCookie === "function" ? csrfRes.headers.getSetCookie() : [];
    const headerWithCsrf = mergeCookieHeader(cookieHeader, csrfCookies);

    const refRes = await fetch(`${SERVER_BACKEND_URL}${refreshPath}`, {
      method: "POST",
      headers: {
        cookie: headerWithCsrf,
        ...(csrfJson.csrfToken ? { "X-CSRF-Token": csrfJson.csrfToken } : {}),
      },
      cache: "no-store",
    });
    if (!refRes.ok) return null;
    const refCookies =
      typeof refRes.headers.getSetCookie === "function" ? refRes.headers.getSetCookie() : [];
    const updatedHeader = mergeCookieHeader(headerWithCsrf, refCookies);
    const data = (await refRes.json().catch(() => ({}))) as {
      authenticated?: boolean;
      admin?: AuthUser | null;
      user?: AuthUser | null;
    };
    return { cookieHeader: updatedHeader, data };
  } catch {
    return null;
  }
}

const resolveAdminSessionContext = cache(async (): Promise<{
  admin: AuthUser | null;
  cookieHeader: string;
}> => {
  try {
    const cookieHeader = await getRawCookieHeader();
    if (!cookieHeader) return { admin: null, cookieHeader: "" };

    const res = await apiFetch<{ authenticated: boolean; admin: AuthUser | null }>(
      "/api/admin/auth/me",
      {},
      cookieHeader,
    );
    if (res.ok && res.data.authenticated && res.data.admin?.role === "ADMIN") {
      return { admin: res.data.admin, cookieHeader };
    }

    if (cookieHeader.includes("maison_admin_refresh=")) {
      const refreshed = await performServerRefresh(cookieHeader, "/api/admin/auth/refresh");
      if (refreshed?.data.authenticated && refreshed.data.admin?.role === "ADMIN") {
        return { admin: refreshed.data.admin, cookieHeader: refreshed.cookieHeader };
      }
    }
  } catch {
    // unreachable backend
  }
  return { admin: null, cookieHeader: "" };
});

const resolveCustomerSessionContext = cache(async (): Promise<{
  user: AuthUser | null;
  cookieHeader: string;
}> => {
  try {
    const cookieHeader = await getRawCookieHeader();
    if (!cookieHeader) return { user: null, cookieHeader: "" };

    const res = await apiFetch<{ authenticated: boolean; user: AuthUser | null }>(
      "/api/auth/me",
      {},
      cookieHeader,
    );
    if (res.ok && res.data.authenticated && res.data.user?.role === "USER") {
      return { user: res.data.user, cookieHeader };
    }

    if (cookieHeader.includes("maison_user_refresh=")) {
      const refreshed = await performServerRefresh(cookieHeader, "/api/auth/refresh");
      if (refreshed?.data.authenticated && refreshed.data.user?.role === "USER") {
        return { user: refreshed.data.user, cookieHeader: refreshed.cookieHeader };
      }
    }
  } catch {
    // unreachable backend
  }
  return { user: null, cookieHeader: "" };
});

export async function fetchActiveStorefrontProducts(): Promise<PerfumeProduct[]> {
  try {
    const res = await apiFetch<{ products: PerfumeProduct[] }>("/api/products");
    if (res.ok && Array.isArray(res.data.products)) {
      return res.data.products;
    }
  } catch {
    // Graceful SSR fallback if backend is offline during static build
  }
  return PERFUMES;
}

export async function fetchStorefrontProductBySlug(
  idOrSlug: string,
): Promise<PerfumeProduct | null> {
  try {
    const res = await apiFetch<{ product: PerfumeProduct }>(
      `/api/products/${encodeURIComponent(idOrSlug)}`,
    );
    if (res.ok && res.data.product) {
      return res.data.product;
    }
    if (res.status === 404) return null;
  } catch {
    return PERFUMES.find((p) => p.id === idOrSlug || p.slug === idOrSlug) ?? null;
  }
  return null;
}

export async function fetchPublicCategories(): Promise<CategoryRecord[]> {
  try {
    const res = await apiFetch<{ categories: CategoryRecord[] }>("/api/categories");
    if (res.ok && Array.isArray(res.data.categories)) return res.data.categories;
  } catch {
    // fallback
  }
  return [];
}

export async function getSessionAdmin(): Promise<AuthUser | null> {
  const ctx = await resolveAdminSessionContext();
  return ctx.admin;
}

export async function getSessionCustomer(): Promise<AuthUser | null> {
  const ctx = await resolveCustomerSessionContext();
  return ctx.user;
}

export async function fetchAdminOverviewServer(): Promise<AdminOverview | null> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return null;
  const res = await apiFetch<AdminOverview>("/api/admin/overview", {}, cookieHeader);
  return res.ok ? res.data : null;
}

export async function fetchAdminProductsServer(): Promise<PerfumeProduct[]> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return [];
  const res = await apiFetch<{ products: PerfumeProduct[] }>("/api/admin/products", {}, cookieHeader);
  return res.ok && Array.isArray(res.data.products) ? res.data.products : [];
}

export async function fetchAdminCategoriesServer(): Promise<CategoryRecord[]> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return [];
  const res = await apiFetch<{ categories: CategoryRecord[] }>("/api/admin/categories", {}, cookieHeader);
  return res.ok && Array.isArray(res.data.categories) ? res.data.categories : [];
}

export async function fetchAdminCouponsServer(): Promise<CouponRecord[]> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return [];
  const res = await apiFetch<{ coupons: CouponRecord[] }>("/api/admin/coupons", {}, cookieHeader);
  return res.ok && Array.isArray(res.data.coupons) ? res.data.coupons : [];
}

export async function fetchAdminOrdersServer(): Promise<OrderRecord[]> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return [];
  const res = await apiFetch<{ orders: OrderRecord[] }>("/api/admin/orders", {}, cookieHeader);
  return res.ok && Array.isArray(res.data.orders) ? res.data.orders : [];
}

export async function fetchAdminCustomersServer(): Promise<CustomerSummary[]> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return [];
  const res = await apiFetch<{ customers: CustomerSummary[] }>("/api/admin/customers", {}, cookieHeader);
  return res.ok && Array.isArray(res.data.customers) ? res.data.customers : [];
}

export async function fetchAdminSettingsServer(): Promise<StoreSettings | null> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return null;
  const res = await apiFetch<{ settings: StoreSettings }>("/api/admin/settings", {}, cookieHeader);
  return res.ok && res.data.settings ? res.data.settings : null;
}

export async function fetchAdminCouponRedemptionsServer(): Promise<CouponRedemptionRecord[]> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return [];
  const res = await apiFetch<{ redemptions: CouponRedemptionRecord[] }>(
    "/api/admin/coupons/redemptions",
    {},
    cookieHeader,
  );
  return res.ok && Array.isArray(res.data.redemptions) ? res.data.redemptions : [];
}

export async function fetchAdminSalesReportServer(): Promise<SalesReport | null> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return null;
  const res = await apiFetch<SalesReport>("/api/admin/reports", {}, cookieHeader);
  return res.ok ? res.data : null;
}

export async function fetchAdminSecurityServer(): Promise<AdminSecurityOverview | null> {
  const { cookieHeader } = await resolveAdminSessionContext();
  if (!cookieHeader) return null;
  const res = await apiFetch<AdminSecurityOverview>("/api/admin/security", {}, cookieHeader);
  return res.ok ? res.data : null;
}
