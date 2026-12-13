import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";

function mapAddressRow(r) {
  return {
    id: r.id,
    userId: r.user_id,
    label: r.label,
    fullName: r.full_name,
    line1: r.line1,
    line2: r.line2 || "",
    city: r.city,
    state: r.state || "",
    postalCode: r.postal_code,
    country: r.country,
    phone: r.phone || "",
    isDefault: Boolean(r.is_default),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function listAddressesByUser(userId) {
  const db = getDb();
  return db
    .prepare("SELECT * FROM customer_addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC")
    .all(userId)
    .map(mapAddressRow);
}

export function createAddress(userId, payload) {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  if (payload.isDefault) {
    db.prepare("UPDATE customer_addresses SET is_default = 0 WHERE user_id = ?").run(userId);
  }
  db.prepare(`
    INSERT INTO customer_addresses (
      id, user_id, label, full_name, line1, line2, city, state, postal_code, country, phone, is_default, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    payload.label || "Residence",
    payload.fullName,
    payload.line1,
    payload.line2 || "",
    payload.city,
    payload.state || "",
    payload.postalCode,
    payload.country || "France",
    payload.phone || "",
    payload.isDefault ? 1 : 0,
    now,
    now,
  );
  const created = db.prepare("SELECT * FROM customer_addresses WHERE id = ?").get(id);
  return mapAddressRow(created);
}

export function deleteAddress(userId, addressId) {
  const db = getDb();
  const res = db.prepare("DELETE FROM customer_addresses WHERE id = ? AND user_id = ?").run(addressId, userId);
  return res.changes > 0;
}
