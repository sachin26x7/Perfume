import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";
import { findProductByIdOrSlug, mapProductRow } from "./productModel.mjs";
import { HttpError } from "../utils/httpError.mjs";

export function listWishlistByUser(userId) {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT p.*
      FROM wishlists w
      JOIN products p ON p.id = w.product_id
      WHERE w.user_id = ? AND p.is_active = 1 AND p.is_published = 1
      ORDER BY w.created_at DESC
    `)
    .all(userId);
  return rows.map(mapProductRow);
}

export function addWishlistItem(userId, productId) {
  const product = findProductByIdOrSlug(productId, {
    includeInactive: false,
    includeDrafts: false,
  });
  if (!product) {
    throw new HttpError(404, "Fragrance not found.");
  }

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO wishlists (id, user_id, product_id, created_at)
    VALUES (?, ?, ?, ?)
  `).run(`wish-${crypto.randomUUID()}`, userId, product.id, now);

  return listWishlistByUser(userId);
}

export function removeWishlistItem(userId, productId) {
  const db = getDb();
  db.prepare("DELETE FROM wishlists WHERE user_id = ? AND product_id = ?").run(userId, productId);
  return listWishlistByUser(userId);
}
