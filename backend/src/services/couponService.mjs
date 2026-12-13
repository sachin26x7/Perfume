import { getDb } from "../config/db.mjs";
import { findCouponByCode } from "../models/couponModel.mjs";
import { findProductByIdOrSlug } from "../models/productModel.mjs";
import { evaluateCouponEligibility, getEffectivePrice } from "./pricingService.mjs";
import { HttpError } from "../utils/httpError.mjs";

export function validateCouponForBag({ code, customerEmail = "", items }) {
  const normalizedCode = String(code || "").trim().toUpperCase();
  if (!normalizedCode) {
    throw new HttpError(400, "Coupon code is required.");
  }

  const coupon = findCouponByCode(normalizedCode);
  if (!coupon) {
    throw new HttpError(404, "Privilege code not found.");
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, "Add at least one fragrance before applying a code.");
  }

  const resolvedItems = [];
  for (const item of items) {
    const product = findProductByIdOrSlug(item.productId, { includeInactive: false, includeDrafts: false });
    if (!product) {
      throw new HttpError(404, `Fragrance '${item.productId}' is unavailable.`);
    }
    const size = product.sizes.includes(Number(item.size)) ? Number(item.size) : product.defaultSize;
    const quantity = Math.max(1, Math.floor(Number(item.quantity || 1)));
    const unitPrice = getEffectivePrice(product, size);
    resolvedItems.push({
      product,
      size,
      quantity,
      lineTotal: unitPrice * quantity,
    });
  }

  const db = getDb();
  const cleanEmail = String(customerEmail || "").trim().toLowerCase();
  let pastOrderCount = 0;
  let customerUseCount = 0;

  if (cleanEmail) {
    pastOrderCount = Number(
      db
        .prepare("SELECT COUNT(*) AS count FROM orders WHERE LOWER(customer_email) = ? AND status != 'cancelled'")
        .get(cleanEmail)?.count || 0,
    );
    customerUseCount = Number(
      db
        .prepare(
          "SELECT COUNT(*) AS count FROM coupon_redemptions WHERE coupon_id = ? AND LOWER(customer_email) = ? AND status = 'applied'",
        )
        .get(coupon.id, cleanEmail)?.count || 0,
    );
  }

  const result = evaluateCouponEligibility(coupon, resolvedItems, pastOrderCount, customerUseCount);
  if (!result.valid) {
    return {
      valid: false,
      code: coupon.code,
      reason: result.reason,
      discountAmount: 0,
      subtotal: result.subtotal,
      total: result.subtotal,
    };
  }

  return {
    valid: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountAmount: result.discountAmount,
    subtotal: result.subtotal,
    total: Math.max(0, Math.round((result.subtotal - result.discountAmount) * 100) / 100),
  };
}
