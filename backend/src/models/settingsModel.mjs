import { getDb } from "../config/db.mjs";

export function getStoreSettings() {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM store_settings").all();
  const map = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return {
    storeName: map.store_name || "MAISON AMBRE",
    currencyCode: map.currency_code || "USD",
    currencySymbol: map.currency_symbol || "$",
    lowStockThreshold: Number(map.low_stock_threshold || 5),
    storefrontTagline: map.storefront_tagline || "THE ART OF FRAGRANCE",
  };
}

export function updateStoreSettings(patch) {
  const db = getDb();
  const upsert = db.prepare(`
    INSERT INTO store_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  if (patch.storeName !== undefined) upsert.run("store_name", String(patch.storeName).trim());
  if (patch.currencyCode !== undefined) upsert.run("currency_code", String(patch.currencyCode).trim());
  if (patch.currencySymbol !== undefined) upsert.run("currency_symbol", String(patch.currencySymbol).trim());
  if (patch.lowStockThreshold !== undefined) {
    upsert.run("low_stock_threshold", String(Math.max(0, Math.floor(Number(patch.lowStockThreshold)))));
  }
  if (patch.storefrontTagline !== undefined) {
    upsert.run("storefront_tagline", String(patch.storefrontTagline).trim());
  }
  return getStoreSettings();
}
