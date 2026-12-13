import { requireAdmin } from "../middleware/auth.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "../models/categoryModel.mjs";
import {
  createCoupon,
  deleteCoupon,
  listCoupons,
  updateCoupon,
} from "../models/couponModel.mjs";
import { findOrderDetailsById, listAllOrders } from "../models/orderModel.mjs";
import { listCouponRedemptions } from "../models/redemptionModel.mjs";
import {
  createProduct,
  deleteProduct,
  findProductByIdOrSlug,
  listProducts,
  updateProduct,
} from "../models/productModel.mjs";
import { getStoreSettings, updateStoreSettings } from "../models/settingsModel.mjs";
import { listCustomers } from "../models/userModel.mjs";
import {
  buildCsvExport,
  getAdminDashboardOverview,
  getSalesReport,
} from "../services/adminService.mjs";
import { adminUpdateOrder } from "../services/orderService.mjs";
import { HttpError } from "../utils/httpError.mjs";
import { parseJsonBody } from "../utils/multipart.mjs";
import { validateCouponPayload } from "../validators/couponValidator.mjs";
import { validateProductPayload } from "../validators/productValidator.mjs";

export async function handleAdminOverview(req, res) {
  requireAdmin(req);
  const overview = getAdminDashboardOverview();
  sendJson(res, 200, overview);
}

export async function handleAdminListProducts(req, res) {
  requireAdmin(req);
  const products = listProducts({ includeInactive: true, includeDrafts: true });
  sendJson(res, 200, { products });
}

export async function handleAdminGetProduct(req, res, params) {
  requireAdmin(req);
  const product = findProductByIdOrSlug(params.id, { includeInactive: true, includeDrafts: true });
  if (!product) throw new HttpError(404, "Product not found.");
  sendJson(res, 200, { product });
}

export async function handleAdminCreateProduct(req, res) {
  requireAdmin(req);
  const body = await parseJsonBody(req);
  validateProductPayload(body, { isCreate: true });
  const product = createProduct(body);
  sendJson(res, 201, { product });
}

export async function handleAdminUpdateProduct(req, res, params) {
  requireAdmin(req);
  const body = await parseJsonBody(req);
  validateProductPayload(body, { isCreate: false });
  const product = updateProduct(params.id, body);
  if (!product) throw new HttpError(404, "Product not found.");
  sendJson(res, 200, { product });
}

export async function handleAdminDeleteProduct(req, res, params) {
  requireAdmin(req);
  const ok = deleteProduct(params.id);
  if (!ok) throw new HttpError(404, "Product not found.");
  sendJson(res, 200, { ok: true });
}

export async function handleAdminListCategories(req, res) {
  requireAdmin(req);
  sendJson(res, 200, { categories: listCategories({ activeOnly: false }) });
}

export async function handleAdminCreateCategory(req, res) {
  requireAdmin(req);
  const body = await parseJsonBody(req);
  if (!body?.name || String(body.name).trim().length < 2) {
    throw new HttpError(400, "Category name is required.");
  }
  const category = createCategory(body);
  sendJson(res, 201, { category });
}

export async function handleAdminUpdateCategory(req, res, params) {
  requireAdmin(req);
  const body = await parseJsonBody(req);
  const updated = updateCategory(params.id, body);
  if (!updated) throw new HttpError(404, "Category not found.");
  sendJson(res, 200, { category: updated });
}

export async function handleAdminDeleteCategory(req, res, params) {
  requireAdmin(req);
  const ok = deleteCategory(params.id);
  if (!ok) throw new HttpError(404, "Category not found.");
  sendJson(res, 200, { ok: true });
}

export async function handleAdminListCoupons(req, res) {
  requireAdmin(req);
  sendJson(res, 200, { coupons: listCoupons() });
}

export async function handleAdminCreateCoupon(req, res) {
  requireAdmin(req);
  const body = await parseJsonBody(req);
  const validated = validateCouponPayload(body);
  const coupon = createCoupon(validated);
  sendJson(res, 201, { coupon });
}

export async function handleAdminUpdateCoupon(req, res, params) {
  requireAdmin(req);
  const body = await parseJsonBody(req);
  const coupon = updateCoupon(params.id, body);
  if (!coupon) throw new HttpError(404, "Coupon not found.");
  sendJson(res, 200, { coupon });
}

export async function handleAdminDeleteCoupon(req, res, params) {
  requireAdmin(req);
  const ok = deleteCoupon(params.id);
  if (!ok) throw new HttpError(404, "Coupon not found.");
  sendJson(res, 200, { ok: true });
}

export async function handleAdminListOrders(req, res, _params, searchParams) {
  requireAdmin(req);
  const status = searchParams.get("status") || "";
  const search = searchParams.get("search") || "";
  const orders = listAllOrders({ status, search });
  sendJson(res, 200, { orders });
}

export async function handleAdminGetOrder(req, res, params) {
  requireAdmin(req);
  const order = findOrderDetailsById(params.id);
  if (!order) throw new HttpError(404, "Order not found.");
  sendJson(res, 200, { order });
}

export async function handleAdminUpdateOrder(req, res, params) {
  const admin = requireAdmin(req);
  const body = await parseJsonBody(req);
  const allowedStatus = new Set(["pending", "confirmed", "dispatched", "delivered", "cancelled"]);
  const allowedPayment = new Set(["pending", "paid", "refunded", "failed"]);
  if (body.status && !allowedStatus.has(body.status)) {
    throw new HttpError(400, "Invalid order status.");
  }
  if (body.paymentStatus && !allowedPayment.has(body.paymentStatus)) {
    throw new HttpError(400, "Invalid payment status.");
  }
  const order = adminUpdateOrder(params.id, {
    status: body.status,
    paymentStatus: body.paymentStatus,
    note: body.note,
    adminUserId: admin.id,
  });
  sendJson(res, 200, { order });
}

export async function handleAdminListCouponRedemptions(req, res, _params, searchParams) {
  requireAdmin(req);
  const couponId = searchParams.get("couponId") || "";
  const redemptions = listCouponRedemptions({ couponId });
  sendJson(res, 200, { redemptions });
}

export async function handleAdminSalesReport(req, res, _params, searchParams) {
  requireAdmin(req);
  const startDate = searchParams.get("startDate") || "";
  const endDate = searchParams.get("endDate") || "";
  const report = getSalesReport({ startDate, endDate });
  sendJson(res, 200, report);
}

export async function handleAdminExportCsv(req, res, _params, searchParams) {
  requireAdmin(req);
  const type = searchParams.get("type") || "orders";
  const startDate = searchParams.get("startDate") || "";
  const endDate = searchParams.get("endDate") || "";
  const { filename, csv } = buildCsvExport(type, { startDate, endDate });
  res.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  });
  res.end(csv);
}

export async function handleAdminListCustomers(req, res) {
  requireAdmin(req);
  const customers = listCustomers();
  sendJson(res, 200, { customers });
}

export async function handleAdminGetSettings(req, res) {
  requireAdmin(req);
  sendJson(res, 200, { settings: getStoreSettings() });
}

export async function handleAdminUpdateSettings(req, res) {
  requireAdmin(req);
  const body = await parseJsonBody(req);
  const settings = updateStoreSettings(body || {});
  sendJson(res, 200, { settings });
}
