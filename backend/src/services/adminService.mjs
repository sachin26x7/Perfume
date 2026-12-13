import { listCoupons } from "../models/couponModel.mjs";
import { listAllOrders } from "../models/orderModel.mjs";
import { listProducts } from "../models/productModel.mjs";
import { listCouponRedemptions } from "../models/redemptionModel.mjs";
import { getStoreSettings } from "../models/settingsModel.mjs";
import { countCustomers } from "../models/userModel.mjs";
import { isWindowActive } from "./pricingService.mjs";

function round2(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function csvEscape(val) {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const head = headers.map(csvEscape).join(",");
  const lines = rows.map((row) => row.map(csvEscape).join(","));
  return [head, ...lines].join("\r\n");
}

export function getSalesReport({ startDate = "", endDate = "" } = {}) {
  const products = listProducts({ includeInactive: true, includeDrafts: true });
  const productMap = new Map(products.map((p) => [p.id, p]));
  const settings = getStoreSettings();
  const allOrders = listAllOrders();

  const startMs = startDate ? Date.parse(startDate) : NaN;
  const endMs = endDate ? Date.parse(endDate + (endDate.length === 10 ? "T23:59:59.999Z" : "")) : NaN;

  const rangedOrders = allOrders.filter((o) => {
    const t = Date.parse(o.createdAt);
    if (!Number.isNaN(startMs) && t < startMs) return false;
    if (!Number.isNaN(endMs) && t > endMs) return false;
    return true;
  });

  const activeOrders = rangedOrders.filter((o) => o.status !== "cancelled");
  const cancelledOrders = rangedOrders.filter((o) => o.status === "cancelled");

  const grossSubtotal = round2(activeOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0));
  const discountTotal = round2(activeOrders.reduce((s, o) => s + Number(o.discountAmount || 0), 0));
  const netRevenue = round2(activeOrders.reduce((s, o) => s + Number(o.total || 0), 0));
  const averageOrderValue =
    activeOrders.length > 0 ? round2(netRevenue / activeOrders.length) : 0;

  const dailyMap = new Map();
  const categoryMap = new Map();
  const productSalesMap = new Map();
  const paymentSummary = { paid: 0, pending: 0, refunded: 0, failed: 0 };

  for (const ord of rangedOrders) {
    const pKey = ord.paymentStatus || "paid";
    paymentSummary[pKey] = (paymentSummary[pKey] || 0) + 1;
  }

  for (const ord of activeOrders) {
    const dayKey = ord.createdAt.slice(0, 10);
    const dayEntry = dailyMap.get(dayKey) || { date: dayKey, orders: 0, revenue: 0, discounts: 0 };
    dayEntry.orders += 1;
    dayEntry.revenue = round2(dayEntry.revenue + Number(ord.total || 0));
    dayEntry.discounts = round2(dayEntry.discounts + Number(ord.discountAmount || 0));
    dailyMap.set(dayKey, dayEntry);

    for (const item of ord.items || []) {
      const prod = productMap.get(item.productId);
      const cat = item.category || prod?.category || "Other";
      const qty = Number(item.quantity || 1);
      const lineTotal = Number(item.lineTotal || 0);

      const catEntry = categoryMap.get(cat) || { category: cat, units: 0, revenue: 0 };
      catEntry.units += qty;
      catEntry.revenue = round2(catEntry.revenue + lineTotal);
      categoryMap.set(cat, catEntry);

      const pEntry = productSalesMap.get(item.productId) || {
        productId: item.productId,
        brand: item.brand,
        name: item.name,
        category: cat,
        units: 0,
        revenue: 0,
      };
      pEntry.units += qty;
      pEntry.revenue = round2(pEntry.revenue + lineTotal);
      productSalesMap.set(item.productId, pEntry);
    }
  }

  const dailySales = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const revenueByCategory = Array.from(categoryMap.values()).sort((a, b) => b.revenue - a.revenue);
  const topSellingProducts = Array.from(productSalesMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  return {
    currencySymbol: settings.currencySymbol,
    currencyCode: settings.currencyCode,
    orderCount: activeOrders.length,
    cancelledCount: cancelledOrders.length,
    grossSubtotal,
    discountTotal,
    netRevenue,
    averageOrderValue,
    paymentSummary,
    dailySales,
    revenueByCategory,
    topSellingProducts,
  };
}

export function getAdminDashboardOverview() {
  const products = listProducts({ includeInactive: true, includeDrafts: true });
  const coupons = listCoupons();
  const orders = listAllOrders();
  const settings = getStoreSettings();
  const totalCustomers = countCustomers();
  const sales = getSalesReport();

  const activeProducts = products.filter((p) => p.isActive && p.isPublished).length;
  const draftProducts = products.filter((p) => !p.isPublished).length;
  const outOfStockProducts = products.filter((p) => p.stock === 0).length;
  const lowStockProducts = products.filter(
    (p) => p.stock > 0 && p.stock <= settings.lowStockThreshold,
  ).length;
  const pendingOrders = orders.filter((o) => o.status === "pending").length;
  const activeCoupons = coupons.filter(
    (c) => c.isActive && isWindowActive(c.startsAt, c.expiresAt),
  ).length;
  const activeDiscounts = products.filter(
    (p) =>
      p.saleEnabled &&
      p.discountType !== "none" &&
      p.discountValue > 0 &&
      isWindowActive(p.saleStart, p.saleEnd),
  ).length;

  return {
    totalProducts: products.length,
    activeProducts,
    draftProducts,
    outOfStockProducts,
    lowStockProducts,
    totalCustomers,
    totalOrders: orders.length,
    pendingOrders,
    totalRevenue: sales.netRevenue,
    totalDiscountsGranted: sales.discountTotal,
    averageOrderValue: sales.averageOrderValue,
    totalCoupons: coupons.length,
    activeCoupons,
    activeDiscounts,
    lowStockThreshold: settings.lowStockThreshold,
    currencySymbol: settings.currencySymbol,
    recentOrders: orders.slice(0, 8),
    revenueByCategory: sales.revenueByCategory,
    topSellingProducts: sales.topSellingProducts.slice(0, 5),
  };
}

export function buildCsvExport(type = "orders", { startDate = "", endDate = "" } = {}) {
  if (type === "inventory") {
    const products = listProducts({ includeInactive: true, includeDrafts: true });
    return {
      filename: "maison-ambre-inventory.csv",
      csv: toCsv(
        ["ID", "SKU", "Brand", "Name", "Category", "Concentration", "Original Price", "Selling Price", "Stock", "Model Type", "Published", "Active"],
        products.map((p) => [
          p.id,
          p.sku,
          p.brand,
          p.name,
          p.category,
          p.concentration,
          p.originalPrice,
          p.price,
          p.stock,
          p.modelType,
          p.isPublished ? "Yes" : "Draft",
          p.isActive ? "Yes" : "No",
        ]),
      ),
    };
  }

  if (type === "redemptions") {
    const redemptions = listCouponRedemptions({ limit: 1000 });
    return {
      filename: "maison-ambre-coupon-redemptions.csv",
      csv: toCsv(
        ["Redemption ID", "Coupon Code", "Order Number", "Customer Name", "Customer Email", "Discount Amount", "Order Total", "Redemption Status", "Redeemed At"],
        redemptions.map((r) => [
          r.id,
          r.couponCode,
          r.orderNumber,
          r.customerName,
          r.customerEmail,
          r.discountAmount,
          r.orderTotal,
          r.status,
          r.redeemedAt,
        ]),
      ),
    };
  }

  if (type === "sales") {
    const report = getSalesReport({ startDate, endDate });
    return {
      filename: "maison-ambre-sales-daily.csv",
      csv: toCsv(
        ["Date", "Orders Count", "Discounts Granted", "Net Revenue"],
        report.dailySales.map((d) => [d.date, d.orders, d.discounts, d.revenue]),
      ),
    };
  }

  const orders = listAllOrders();
  return {
    filename: "maison-ambre-orders.csv",
    csv: toCsv(
      ["Order Number", "Customer Name", "Customer Email", "Shipping Address", "Items Count", "Subtotal", "Coupon", "Discount", "Total", "Payment Status", "Order Status", "Created At"],
      orders.map((o) => [
        o.orderNumber,
        o.customerName,
        o.customerEmail,
        o.shippingAddress,
        o.items.reduce((s, i) => s + Number(i.quantity || 1), 0),
        o.subtotal,
        o.couponCode || "",
        o.discountAmount,
        o.total,
        o.paymentStatus,
        o.status,
        o.createdAt,
      ]),
    ),
  };
}
