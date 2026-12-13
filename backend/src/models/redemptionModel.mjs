import { getDb } from "../config/db.mjs";

export function listCouponRedemptions({ couponId = "", limit = 200 } = {}) {
  const db = getDb();
  const clauses = [];
  const params = [];
  if (couponId) {
    clauses.push("cr.coupon_id = ?");
    params.push(couponId);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  params.push(Math.min(Math.max(1, Number(limit || 200)), 1000));

  const rows = db
    .prepare(`
      SELECT cr.*, o.order_number, o.customer_name, o.total AS order_total, o.status AS order_status
      FROM coupon_redemptions cr
      LEFT JOIN orders o ON o.id = cr.order_id
      ${where}
      ORDER BY cr.redeemed_at DESC
      LIMIT ?
    `)
    .all(...params);

  return rows.map((r) => ({
    id: r.id,
    couponId: r.coupon_id,
    couponCode: r.coupon_code,
    orderId: r.order_id,
    orderNumber: r.order_number || r.order_id,
    customerName: r.customer_name || "",
    customerEmail: r.customer_email,
    discountAmount: Number(r.discount_amount || 0),
    orderTotal: Number(r.order_total || 0),
    orderStatus: r.order_status || "",
    status: r.status || "applied",
    redeemedAt: r.redeemed_at,
  }));
}
