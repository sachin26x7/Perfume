import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";
import { clearUserCart } from "../models/cartModel.mjs";
import { findCouponByCode } from "../models/couponModel.mjs";
import { findOrderById, findOrderDetailsById, updateOrderStatus } from "../models/orderModel.mjs";
import { findProductByIdOrSlug } from "../models/productModel.mjs";
import { getStoreSettings } from "../models/settingsModel.mjs";
import {
  calculateShippingCharge,
  evaluateCouponEligibility,
  getEffectivePrice,
  roundCurrency,
} from "./pricingService.mjs";
import { HttpError } from "../utils/httpError.mjs";

export function quoteCustomerOrder({
  customerEmail,
  couponCode = null,
  items = [],
}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, "Order must include at least one fragrance.");
  }

  const db = getDb();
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
    if (product.stock < quantity) {
      throw new HttpError(409, `Insufficient boutique stock for ${product.brand} ${product.name}.`);
    }

    const unitPrice = getEffectivePrice(product, size);
    const lineTotal = roundCurrency(unitPrice * quantity);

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

  const subtotal = roundCurrency(resolvedItems.reduce((sum, it) => sum + it.lineTotal, 0));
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

    discountAmount = roundCurrency(eligibility.discountAmount);
    appliedCode = coupon.code;
    appliedCouponId = coupon.id;
  }

  const afterDiscount = Math.max(0, roundCurrency(subtotal - discountAmount));
  const shippingCharge = calculateShippingCharge(afterDiscount);
  const taxAmount = 0; // Taxes included in maison pricing
  const total = roundCurrency(afterDiscount + shippingCharge + taxAmount);

  return {
    items: resolvedItems,
    subtotal,
    discountAmount,
    appliedCode,
    appliedCouponId,
    shippingCharge,
    taxAmount,
    total,
  };
}

export function placeCustomerOrder({
  userId,
  customerName,
  customerEmail,
  customerPhone = "",
  alternatePhone = "",
  deliveryInstructions = "",
  shippingAddress,
  shippingDetails = {},
  couponCode = null,
  paymentMethod = "storefront_checkout",
  deferPayment = false,
  idempotencyKey = "",
  items,
}) {
  if (!userId) {
    throw new HttpError(401, "Customer authentication required to place an order.");
  }
  const db = getDb();
  const now = new Date().toISOString();
  const settings = getStoreSettings();

  if (idempotencyKey) {
    const existingRow = db
      .prepare("SELECT id FROM orders WHERE user_id = ? AND idempotency_key = ? LIMIT 1")
      .get(userId, idempotencyKey);
    if (existingRow) {
      const existingOrder = findOrderById(existingRow.id);
      if (existingOrder && existingOrder.status !== "cancelled") {
        return { order: existingOrder, deduplicated: true };
      }
    }
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const quote = quoteCustomerOrder({ customerEmail, couponCode, items });

    for (const item of quote.items) {
      const stockRes = db
        .prepare("UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ? AND is_active = 1 AND is_published = 1")
        .run(item.quantity, now, item.productId, item.quantity);

      if (stockRes.changes === 0) {
        throw new HttpError(409, `Insufficient boutique stock for ${item.brand} ${item.name}.`);
      }
    }

    if (quote.appliedCouponId) {
      const incRes = db
        .prepare(
          "UPDATE coupons SET used_count = used_count + 1, updated_at = ? WHERE id = ? AND (usage_limit IS NULL OR used_count < usage_limit)",
        )
        .run(now, quote.appliedCouponId);

      if (incRes.changes === 0) {
        throw new HttpError(409, "This privilege code has just reached its redemption limit.");
      }
    }

    const orderId = `ord-${crypto.randomUUID()}`;
    const orderNumber = `MA-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const initialPaymentStatus = deferPayment ? "pending" : "paid";
    const txRef = deferPayment ? "" : `TXN-${orderNumber}`;

    db.prepare(`
      INSERT INTO orders (
        id, order_number, user_id, customer_name, customer_email, customer_phone,
        alternate_phone, delivery_instructions, shipping_address, shipping_address_json,
        items_json, subtotal, discount_amount, shipping_charge, tax_amount,
        coupon_code, total, status, payment_status, payment_method, transaction_ref,
        idempotency_key, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      orderNumber,
      userId,
      customerName,
      customerEmail.toLowerCase(),
      customerPhone,
      alternatePhone,
      deliveryInstructions,
      shippingAddress,
      JSON.stringify(shippingDetails || {}),
      JSON.stringify(quote.items),
      quote.subtotal,
      quote.discountAmount,
      quote.shippingCharge,
      quote.taxAmount,
      quote.appliedCode,
      quote.total,
      initialPaymentStatus,
      paymentMethod,
      txRef,
      idempotencyKey || "",
      now,
      now,
    );

    if (quote.appliedCouponId && quote.appliedCode) {
      db.prepare(`
        INSERT INTO coupon_redemptions (
          id, coupon_id, coupon_code, order_id, user_id, customer_email, discount_amount, status, redeemed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'applied', ?)
      `).run(
        `cr-${crypto.randomUUID()}`,
        quote.appliedCouponId,
        quote.appliedCode,
        orderId,
        userId,
        customerEmail.toLowerCase(),
        quote.discountAmount,
        now,
      );
    }

    if (!deferPayment) {
      db.prepare(`
        INSERT INTO payment_records (
          id, order_id, payment_method, amount, currency, status, transaction_ref, recorded_at
        ) VALUES (?, ?, ?, ?, ?, 'paid', ?, ?)
      `).run(
        `pay-${crypto.randomUUID()}`,
        orderId,
        paymentMethod,
        quote.total,
        settings.currencyCode || "USD",
        txRef,
        now,
      );
      clearUserCart(userId);
    }

    db.prepare(`
      INSERT INTO order_status_history (
        id, order_id, previous_status, next_status, changed_by_user_id, note, changed_at
      ) VALUES (?, ?, NULL, 'pending', ?, 'Order submitted at boutique checkout', ?)
    `).run(`osh-${crypto.randomUUID()}`, orderId, userId, now);

    db.exec("COMMIT");
    return { order: findOrderById(orderId), deduplicated: false };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function initiateOrderPayment({ orderId, userId, userEmail = "", paymentMethod = "card" }) {
  const order = findOrderById(orderId);
  if (!order) {
    throw new HttpError(404, "Order not found.");
  }
  const ownsOrder =
    (order.userId && order.userId === userId) ||
    (!order.userId && order.customerEmail.toLowerCase() === String(userEmail).toLowerCase());
  if (!ownsOrder) {
    throw new HttpError(403, "Forbidden: You do not own this order.");
  }
  if (order.status === "cancelled") {
    throw new HttpError(409, "Cannot initiate payment for a cancelled order.");
  }
  if (order.paymentStatus === "paid") {
    throw new HttpError(409, "Order has already been paid.");
  }

  const db = getDb();
  const settings = getStoreSettings();
  const paymentIntentId = `pi-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const cleanMethod = String(paymentMethod || "card").trim().toLowerCase() || "card";

  db.prepare(`
    INSERT INTO payment_records (
      id, order_id, payment_method, amount, currency, status, transaction_ref, recorded_at
    ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
  `).run(
    paymentIntentId,
    order.id,
    cleanMethod,
    order.total,
    settings.currencyCode || "USD",
    `INTENT-${order.orderNumber}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
    now,
  );

  return {
    paymentIntentId,
    orderId: order.id,
    orderNumber: order.orderNumber,
    paymentMethod: cleanMethod,
    amount: order.total,
    currency: settings.currencyCode || "USD",
    status: "pending",
  };
}

export function confirmOrderPayment({
  orderId,
  userId,
  userEmail = "",
  paymentIntentId,
  simulateOutcome = "succeeded",
}) {
  const order = findOrderById(orderId);
  if (!order) {
    throw new HttpError(404, "Order not found.");
  }
  const ownsOrder =
    (order.userId && order.userId === userId) ||
    (!order.userId && order.customerEmail.toLowerCase() === String(userEmail).toLowerCase());
  if (!ownsOrder) {
    throw new HttpError(403, "Forbidden: You do not own this order.");
  }
  if (order.status === "cancelled") {
    throw new HttpError(409, "Cannot confirm payment on a cancelled order.");
  }
  if (order.paymentStatus === "paid") {
    return order;
  }

  const db = getDb();
  const intent = db
    .prepare("SELECT * FROM payment_records WHERE id = ? AND order_id = ? AND status = 'pending'")
    .get(String(paymentIntentId || ""), order.id);

  if (!intent) {
    throw new HttpError(400, "Invalid or expired payment intent for this order.");
  }
  if (Math.abs(Number(intent.amount) - Number(order.total)) > 0.01) {
    throw new HttpError(400, "Payment amount verification failed against authoritative order total.");
  }

  const now = new Date().toISOString();

  if (simulateOutcome !== "succeeded") {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`
        INSERT INTO payment_records (
          id, order_id, payment_method, amount, currency, status, transaction_ref, recorded_at
        ) VALUES (?, ?, ?, ?, ?, 'failed', ?, ?)
      `).run(
        `pay-${crypto.randomUUID()}`,
        order.id,
        intent.payment_method,
        order.total,
        intent.currency,
        `DECLINED-${order.orderNumber}`,
        now,
      );
      db.prepare("UPDATE orders SET payment_status = 'failed', updated_at = ? WHERE id = ?").run(
        now,
        order.id,
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    throw new HttpError(402, "Payment authorization failed or was declined. Order was not marked paid.");
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const txRef = `TXN-${order.orderNumber}`;
    db.prepare("UPDATE payment_records SET status = 'superseded' WHERE id = ?").run(intent.id);
    db.prepare(`
      INSERT INTO payment_records (
        id, order_id, payment_method, amount, currency, status, transaction_ref, recorded_at
      ) VALUES (?, ?, ?, ?, ?, 'paid', ?, ?)
    `).run(
      `pay-${crypto.randomUUID()}`,
      order.id,
      intent.payment_method,
      order.total,
      intent.currency,
      txRef,
      now,
    );
    db.prepare(`
      UPDATE orders
      SET payment_status = 'paid',
          payment_method = ?,
          transaction_ref = ?,
          updated_at = ?
      WHERE id = ?
    `).run(intent.payment_method, txRef, now, order.id);
    clearUserCart(userId);
    db.exec("COMMIT");
    return findOrderById(order.id);
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function cancelOrderPayment({ orderId, userId, userEmail = "", paymentIntentId = "" }) {
  const order = findOrderById(orderId);
  if (!order) {
    throw new HttpError(404, "Order not found.");
  }
  const ownsOrder =
    (order.userId && order.userId === userId) ||
    (!order.userId && order.customerEmail.toLowerCase() === String(userEmail).toLowerCase());
  if (!ownsOrder) {
    throw new HttpError(403, "Forbidden: You do not own this order.");
  }
  if (order.paymentStatus === "paid") {
    throw new HttpError(409, "Cannot cancel an already paid order.");
  }
  if (order.status === "cancelled") {
    return order;
  }

  const db = getDb();
  const now = new Date().toISOString();
  const settings = getStoreSettings();

  db.exec("BEGIN IMMEDIATE");
  try {
    const incStock = db.prepare("UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?");
    for (const item of order.items) {
      incStock.run(Math.max(1, Number(item.quantity || 1)), now, item.productId);
    }

    if (order.couponCode) {
      db.prepare(
        "UPDATE coupons SET used_count = MAX(0, used_count - 1), updated_at = ? WHERE code = ?",
      ).run(now, order.couponCode);
      db.prepare(
        "UPDATE coupon_redemptions SET status = 'reversed' WHERE order_id = ?",
      ).run(order.id);
    }

    if (paymentIntentId) {
      db.prepare("UPDATE payment_records SET status = 'cancelled' WHERE id = ? AND order_id = ?").run(
        paymentIntentId,
        order.id,
      );
    }

    db.prepare(`
      INSERT INTO payment_records (
        id, order_id, payment_method, amount, currency, status, transaction_ref, recorded_at
      ) VALUES (?, ?, ?, ?, ?, 'cancelled', ?, ?)
    `).run(
      `pay-${crypto.randomUUID()}`,
      order.id,
      order.paymentMethod || "card",
      order.total,
      settings.currencyCode || "USD",
      `CANCEL-${order.orderNumber}`,
      now,
    );

    db.prepare(`
      UPDATE orders
      SET status = 'cancelled',
          payment_status = 'cancelled',
          updated_at = ?
      WHERE id = ?
    `).run(now, order.id);

    db.prepare(`
      INSERT INTO order_status_history (
        id, order_id, previous_status, next_status, changed_by_user_id, note, changed_at
      ) VALUES (?, ?, ?, 'cancelled', ?, 'Customer cancelled payment prior to authorization', ?)
    `).run(`osh-${crypto.randomUUID()}`, order.id, order.status, userId, now);

    db.exec("COMMIT");
    return findOrderById(order.id);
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
