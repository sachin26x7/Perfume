import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";
import { findCouponByCode } from "../models/couponModel.mjs";
import { findOrderById, findOrderDetailsById, updateOrderStatus } from "../models/orderModel.mjs";
import { findProductByIdOrSlug } from "../models/productModel.mjs";
import { getStoreSettings } from "../models/settingsModel.mjs";
import { evaluateCouponEligibility, getEffectivePrice } from "./pricingService.mjs";
import { HttpError } from "../utils/httpError.mjs";

export function placeCustomerOrder({
  userId = null,
  customerName,
  customerEmail,
  customerPhone = "",
  shippingAddress,
  couponCode = null,
  items,
}) {
  const db = getDb();
  const now = new Date().toISOString();
  const settings = getStoreSettings();

  db.exec("BEGIN IMMEDIATE");
  try {
    const resolvedItems = [];
    const evaluableItems = [];

    for (const reqItem of items) {
      const product = findProductByIdOrSlug(reqItem.productId, {
        includeInactive: false,
        includeDrafts: false,
      });
      if (!product) {
        throw new HttpError(404, `Fragrance '${reqItem.productId}' is no longer available.`);
      }

      const size = product.sizes.includes(Number(reqItem.size))
        ? Number(reqItem.size)
        : product.defaultSize;
      const quantity = Math.max(1, Math.floor(Number(reqItem.quantity || 1)));
      const unitPrice = getEffectivePrice(product, size);
      const lineTotal = unitPrice * quantity;

      const stockRes = db
        .prepare("UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ? AND is_active = 1 AND is_published = 1")
        .run(quantity, now, product.id, quantity);

      if (stockRes.changes === 0) {
        throw new HttpError(409, `Insufficient boutique stock for ${product.brand} ${product.name}.`);
      }

      resolvedItems.push({
        productId: product.id,
        name: product.name,
        brand: product.brand,
        category: product.category,
        sku: product.sku,
        size,
        quantity,
        unitPrice,
        lineTotal,
      });
      evaluableItems.push({ product, size, quantity, lineTotal });
    }

    const subtotal = resolvedItems.reduce((sum, it) => sum + it.lineTotal, 0);
    let discountAmount = 0;
    let appliedCode = null;
    let appliedCouponId = null;

    if (couponCode) {
      const coupon = findCouponByCode(couponCode);
      if (!coupon) {
        throw new HttpError(404, `Privilege code '${couponCode}' does not exist.`);
      }

      const pastOrders = Number(
        db
          .prepare("SELECT COUNT(*) AS count FROM orders WHERE LOWER(customer_email) = ? AND status != 'cancelled'")
          .get(customerEmail.toLowerCase())?.count || 0,
      );
      const customerUseCount = Number(
        db
          .prepare(
            "SELECT COUNT(*) AS count FROM coupon_redemptions WHERE coupon_id = ? AND LOWER(customer_email) = ? AND status = 'applied'",
          )
          .get(coupon.id, customerEmail.toLowerCase())?.count || 0,
      );

      const eligibility = evaluateCouponEligibility(
        coupon,
        evaluableItems,
        pastOrders,
        customerUseCount,
      );
      if (!eligibility.valid) {
        throw new HttpError(400, eligibility.reason || "Coupon is not valid for this order.");
      }

      const incRes = db
        .prepare(
          "UPDATE coupons SET used_count = used_count + 1, updated_at = ? WHERE id = ? AND (usage_limit IS NULL OR used_count < usage_limit)",
        )
        .run(now, coupon.id);

      if (incRes.changes === 0) {
        throw new HttpError(409, "This privilege code has just reached its redemption limit.");
      }

      discountAmount = eligibility.discountAmount;
      appliedCode = coupon.code;
      appliedCouponId = coupon.id;
    }

    const total = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
    const orderId = `ord-${crypto.randomUUID()}`;
    const orderNumber = `MA-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    db.prepare(`
      INSERT INTO orders (
        id, order_number, user_id, customer_name, customer_email, customer_phone,
        shipping_address, items_json, subtotal, discount_amount, coupon_code, total,
        status, payment_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'paid', ?, ?)
    `).run(
      orderId,
      orderNumber,
      userId,
      customerName,
      customerEmail.toLowerCase(),
      customerPhone,
      shippingAddress,
      JSON.stringify(resolvedItems),
      subtotal,
      discountAmount,
      appliedCode,
      total,
      now,
      now,
    );

    if (appliedCouponId && appliedCode) {
      db.prepare(`
        INSERT INTO coupon_redemptions (
          id, coupon_id, coupon_code, order_id, user_id, customer_email, discount_amount, status, redeemed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'applied', ?)
      `).run(
        `cr-${crypto.randomUUID()}`,
        appliedCouponId,
        appliedCode,
        orderId,
        userId,
        customerEmail.toLowerCase(),
        discountAmount,
        now,
      );
    }

    db.prepare(`
      INSERT INTO payment_records (
        id, order_id, payment_method, amount, currency, status, transaction_ref, recorded_at
      ) VALUES (?, ?, 'storefront_checkout', ?, ?, 'paid', ?, ?)
    `).run(
      `pay-${crypto.randomUUID()}`,
      orderId,
      total,
      settings.currencyCode || "USD",
      `TXN-${orderNumber}`,
      now,
    );

    db.prepare(`
      INSERT INTO order_status_history (
        id, order_id, previous_status, next_status, changed_by_user_id, note, changed_at
      ) VALUES (?, ?, NULL, 'pending', ?, 'Order submitted at boutique checkout', ?)
    `).run(`osh-${crypto.randomUUID()}`, orderId, userId, now);

    db.exec("COMMIT");
    return findOrderById(orderId);
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function adminUpdateOrder(orderId, { status, paymentStatus, note = "", adminUserId = null }) {
  const db = getDb();
  const existing = findOrderById(orderId);
  if (!existing) {
    throw new HttpError(404, "Order not found.");
  }

  const now = new Date().toISOString();
  const settings = getStoreSettings();

  db.exec("BEGIN IMMEDIATE");
  try {
    if (status === "cancelled" && existing.status !== "cancelled") {
      const incStock = db.prepare("UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?");
      for (const item of existing.items) {
        incStock.run(Math.max(1, Number(item.quantity || 1)), now, item.productId);
      }
      if (existing.couponCode) {
        db.prepare(
          "UPDATE coupons SET used_count = MAX(0, used_count - 1), updated_at = ? WHERE code = ?",
        ).run(now, existing.couponCode);
        db.prepare(
          "UPDATE coupon_redemptions SET status = 'reversed' WHERE order_id = ?",
        ).run(orderId);
      }
    }

    if (status && status !== existing.status) {
      db.prepare(`
        INSERT INTO order_status_history (
          id, order_id, previous_status, next_status, changed_by_user_id, note, changed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        `osh-${crypto.randomUUID()}`,
        orderId,
        existing.status,
        status,
        adminUserId,
        String(note || "").trim() || `Status changed from ${existing.status} to ${status}`,
        now,
      );
    }

    if (paymentStatus && paymentStatus !== existing.paymentStatus) {
      db.prepare(`
        INSERT INTO payment_records (
          id, order_id, payment_method, amount, currency, status, transaction_ref, recorded_at
        ) VALUES (?, ?, 'admin_update', ?, ?, ?, ?, ?)
      `).run(
        `pay-${crypto.randomUUID()}`,
        orderId,
        existing.total,
        settings.currencyCode || "USD",
        paymentStatus,
        `TXN-${existing.orderNumber}-${paymentStatus.toUpperCase()}`,
        now,
      );
    }

    updateOrderStatus(orderId, { status, paymentStatus });
    db.exec("COMMIT");
    return findOrderDetailsById(orderId);
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
