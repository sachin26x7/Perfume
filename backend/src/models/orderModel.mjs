import { getDb } from "../config/db.mjs";

export function mapOrderRow(row) {
  let shippingAddressDetails = null;
  try {
    const parsed = JSON.parse(row.shipping_address_json || "{}");
    if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
      shippingAddressDetails = parsed;
    }
  } catch {
    shippingAddressDetails = null;
  }

  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id || null,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone || "",
    alternatePhone: row.alternate_phone || "",
    deliveryInstructions: row.delivery_instructions || "",
    shippingAddress: row.shipping_address,
    shippingAddressDetails,
    items: JSON.parse(row.items_json || "[]"),
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount || 0),
    shippingCharge: Number(row.shipping_charge || 0),
    taxAmount: Number(row.tax_amount || 0),
    couponCode: row.coupon_code || null,
    total: Number(row.total),
    status: row.status,
    paymentStatus: row.payment_status || "paid",
    paymentMethod: row.payment_method || "storefront_checkout",
    transactionRef: row.transaction_ref || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listAllOrders({ status = "", search = "" } = {}) {
  const db = getDb();
  const clauses = [];
  const params = [];
  if (status && status !== "all") {
    clauses.push("status = ?");
    params.push(status);
  }
  if (search) {
    clauses.push("(LOWER(order_number) LIKE ? OR LOWER(customer_name) LIKE ? OR LOWER(customer_email) LIKE ?)");
    const q = `%${search.toLowerCase()}%`;
    params.push(q, q, q);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  return db
    .prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC`)
    .all(...params)
    .map(mapOrderRow);
}

export function listOrdersByUser(userId, email) {
  const db = getDb();
  return db
    .prepare(
      "SELECT * FROM orders WHERE user_id = ? OR LOWER(customer_email) = LOWER(?) ORDER BY created_at DESC",
    )
    .all(userId, email)
    .map(mapOrderRow);
}

export function findOrderById(id) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  return row ? mapOrderRow(row) : null;
}

export function findOrderDetailsById(id) {
  const order = findOrderById(id);
  if (!order) return null;
  const db = getDb();

  const statusHistory = db
    .prepare(`
      SELECT h.*, u.name AS changed_by_name, u.email AS changed_by_email
      FROM order_status_history h
      LEFT JOIN users u ON u.id = h.changed_by_user_id
      WHERE h.order_id = ?
      ORDER BY h.changed_at ASC
    `)
    .all(id)
    .map((h) => ({
      id: h.id,
      orderId: h.order_id,
      previousStatus: h.previous_status || null,
      nextStatus: h.next_status,
      changedByName: h.changed_by_name || (h.changed_by_user_id ? "Administrator" : "System"),
      changedByEmail: h.changed_by_email || null,
      note: h.note || "",
      changedAt: h.changed_at,
    }));

  const paymentRecords = db
    .prepare("SELECT * FROM payment_records WHERE order_id = ? ORDER BY recorded_at ASC")
    .all(id)
    .map((p) => ({
      id: p.id,
      orderId: p.order_id,
      paymentMethod: p.payment_method,
      amount: Number(p.amount),
      currency: p.currency,
      status: p.status,
      transactionRef: p.transaction_ref,
      recordedAt: p.recorded_at,
    }));

  return {
    ...order,
    statusHistory,
    paymentRecords,
  };
}

export function updateOrderStatus(id, { status, paymentStatus }) {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE orders SET status = ?, payment_status = ?, updated_at = ? WHERE id = ?
  `).run(
    status ?? existing.status,
    paymentStatus ?? existing.payment_status ?? "paid",
    now,
    id,
  );
  return findOrderById(id);
}
