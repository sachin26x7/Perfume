import { getDb } from "../config/db.mjs";
import { findProductByIdOrSlug } from "./productModel.mjs";
import { getEffectivePrice } from "../services/pricingService.mjs";

function normalizeAndHydrateCart(rawItems = []) {
  const deduped = new Map();

  for (const entry of Array.isArray(rawItems) ? rawItems : []) {
    const productRef = String(entry?.productId || entry?.product?.id || "").trim();
    if (!productRef) continue;

    const product = findProductByIdOrSlug(productRef, {
      includeInactive: false,
      includeDrafts: false,
    });
    if (!product || Number(product.stock || 0) <= 0) continue;

    const requestedSize = Number(entry?.size || product.defaultSize);
    const size = product.sizes.includes(requestedSize) ? requestedSize : product.defaultSize;
    const requestedQty = Math.max(1, Math.floor(Number(entry?.quantity || 1)));

    const key = `${product.id}::${size}`;
    const existing = deduped.get(key);
    const nextQty = Math.min(product.stock, (existing ? existing.quantity : 0) + requestedQty);
    const unitPrice = getEffectivePrice(product, size);

    deduped.set(key, {
      product,
      productId: product.id,
      size,
      quantity: nextQty,
      unitPrice,
      lineTotal: Math.round(unitPrice * nextQty * 100) / 100,
    });
  }

  const items = Array.from(deduped.values());
  const subtotal = Math.round(items.reduce((sum, it) => sum + it.lineTotal, 0) * 100) / 100;
  const count = items.reduce((sum, it) => sum + it.quantity, 0);
  return { items, subtotal, count };
}

function serializeForStorage(hydratedItems) {
  return JSON.stringify(
    hydratedItems.map((it) => ({
      productId: it.productId,
      size: it.size,
      quantity: it.quantity,
    })),
  );
}

export function getUserCart(userId) {
  const db = getDb();
  const row = db.prepare("SELECT items_json FROM carts WHERE user_id = ?").get(userId);
  const parsed = row ? JSON.parse(row.items_json || "[]") : [];
  return normalizeAndHydrateCart(parsed);
}

export function replaceUserCart(userId, rawItems) {
  const db = getDb();
  const hydrated = normalizeAndHydrateCart(rawItems);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO carts (user_id, items_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      items_json = excluded.items_json,
      updated_at = excluded.updated_at
  `).run(userId, serializeForStorage(hydrated.items), now);

  return hydrated;
}

export function mergeGuestCartIntoUser(userId, guestItems) {
  const db = getDb();
  const row = db.prepare("SELECT items_json FROM carts WHERE user_id = ?").get(userId);
  const savedRaw = row ? JSON.parse(row.items_json || "[]") : [];
  const combined = [
    ...(Array.isArray(savedRaw) ? savedRaw : []),
    ...(Array.isArray(guestItems) ? guestItems : []),
  ];
  return replaceUserCart(userId, combined);
}

export function clearUserCart(userId) {
  if (!userId) return;
  const db = getDb();
  db.prepare("DELETE FROM carts WHERE user_id = ?").run(userId);
}
