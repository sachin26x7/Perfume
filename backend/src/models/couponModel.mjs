import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";

export function mapCouponRow(row) {
  return {
    id: row.id,
    code: row.code,
    description: row.description || "",
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minOrderAmount: Number(row.min_order_amount || 0),
    maxDiscountAmount: row.max_discount_amount !== null ? Number(row.max_discount_amount) : null,
    startsAt: row.starts_at || null,
    expiresAt: row.expires_at || null,
    usageLimit: row.usage_limit !== null ? Number(row.usage_limit) : null,
    usedCount: Number(row.used_count || 0),
    perCustomerLimit: row.per_customer_limit !== null ? Number(row.per_customer_limit) : null,
    firstOrderOnly: Boolean(row.first_order_only),
    applicableProductIds: JSON.parse(row.applicable_product_ids_json || "[]"),
    applicableCategories: JSON.parse(row.applicable_categories_json || "[]"),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listCoupons() {
  const db = getDb();
  return db.prepare("SELECT * FROM coupons ORDER BY created_at DESC").all().map(mapCouponRow);
}

export function findCouponByCode(code) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM coupons WHERE code = ?").get(String(code).trim().toUpperCase());
  return row ? mapCouponRow(row) : null;
}

export function findCouponById(id) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM coupons WHERE id = ?").get(id);
  return row ? mapCouponRow(row) : null;
}

export function createCoupon(payload) {
  const db = getDb();
  const id = `coupon-${crypto.randomBytes(5).toString("hex")}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO coupons (
      id, code, description, discount_type, discount_value,
      min_order_amount, max_discount_amount, starts_at, expires_at,
      usage_limit, used_count, per_customer_limit, first_order_only,
      applicable_product_ids_json, applicable_categories_json, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(payload.code).trim().toUpperCase(),
    String(payload.description || "").trim(),
    payload.discountType,
    Number(payload.discountValue),
    Number(payload.minOrderAmount || 0),
    payload.maxDiscountAmount !== null && payload.maxDiscountAmount !== undefined && payload.maxDiscountAmount !== ""
      ? Number(payload.maxDiscountAmount)
      : null,
    payload.startsAt || null,
    payload.expiresAt || null,
    payload.usageLimit !== null && payload.usageLimit !== undefined && payload.usageLimit !== ""
      ? Math.floor(Number(payload.usageLimit))
      : null,
    payload.perCustomerLimit !== null && payload.perCustomerLimit !== undefined && payload.perCustomerLimit !== ""
      ? Math.floor(Number(payload.perCustomerLimit))
      : null,
    payload.firstOrderOnly ? 1 : 0,
    JSON.stringify(payload.applicableProductIds || []),
    JSON.stringify(payload.applicableCategories || []),
    payload.isActive === false ? 0 : 1,
    now,
    now,
  );
  return findCouponById(id);
}

export function updateCoupon(id, payload) {
  const db = getDb();
  const existing = findCouponById(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE coupons SET
      code = ?, description = ?, discount_type = ?, discount_value = ?,
      min_order_amount = ?, max_discount_amount = ?, starts_at = ?, expires_at = ?,
      usage_limit = ?, per_customer_limit = ?, first_order_only = ?,
      applicable_product_ids_json = ?, applicable_categories_json = ?, is_active = ?, updated_at = ?
    WHERE id = ?
  `).run(
    String(payload.code ?? existing.code).trim().toUpperCase(),
    String(payload.description ?? existing.description).trim(),
    payload.discountType ?? existing.discountType,
    Number(payload.discountValue ?? existing.discountValue),
    Number(payload.minOrderAmount ?? existing.minOrderAmount),
    payload.maxDiscountAmount !== undefined
      ? payload.maxDiscountAmount === null || payload.maxDiscountAmount === ""
        ? null
        : Number(payload.maxDiscountAmount)
      : existing.maxDiscountAmount,
    payload.startsAt !== undefined ? payload.startsAt || null : existing.startsAt,
    payload.expiresAt !== undefined ? payload.expiresAt || null : existing.expiresAt,
    payload.usageLimit !== undefined
      ? payload.usageLimit === null || payload.usageLimit === ""
        ? null
        : Math.floor(Number(payload.usageLimit))
      : existing.usageLimit,
    payload.perCustomerLimit !== undefined
      ? payload.perCustomerLimit === null || payload.perCustomerLimit === ""
        ? null
        : Math.floor(Number(payload.perCustomerLimit))
      : existing.perCustomerLimit,
    payload.firstOrderOnly !== undefined ? (payload.firstOrderOnly ? 1 : 0) : existing.firstOrderOnly ? 1 : 0,
    JSON.stringify(payload.applicableProductIds ?? existing.applicableProductIds),
    JSON.stringify(payload.applicableCategories ?? existing.applicableCategories),
    payload.isActive !== undefined ? (payload.isActive ? 1 : 0) : existing.isActive ? 1 : 0,
    now,
    id,
  );
  return findCouponById(id);
}

export function deleteCoupon(id) {
  const db = getDb();
  const res = db.prepare("DELETE FROM coupons WHERE id = ?").run(id);
  return res.changes > 0;
}
