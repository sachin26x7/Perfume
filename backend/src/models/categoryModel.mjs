import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";

function mapCategoryRow(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description || "",
    displayOrder: Number(row.display_order || 0),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listCategories({ activeOnly = false } = {}) {
  const db = getDb();
  const sql = activeOnly
    ? "SELECT * FROM categories WHERE is_active = 1 ORDER BY display_order ASC, name ASC"
    : "SELECT * FROM categories ORDER BY display_order ASC, name ASC";
  return db.prepare(sql).all().map(mapCategoryRow);
}

export function findCategoryById(id) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
  return row ? mapCategoryRow(row) : null;
}

export function createCategory(payload) {
  const db = getDb();
  const now = new Date().toISOString();
  const slug =
    (payload.slug || payload.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || `cat-${Date.now()}`;
  const id = `cat-${slug}-${crypto.randomBytes(2).toString("hex")}`;
  db.prepare(`
    INSERT INTO categories (id, slug, name, description, display_order, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    slug,
    payload.name.trim(),
    (payload.description || "").trim(),
    Number(payload.displayOrder || 0),
    payload.isActive === false ? 0 : 1,
    now,
    now,
  );
  return findCategoryById(id);
}

export function updateCategory(id, payload) {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE categories
    SET name = ?, description = ?, display_order = ?, is_active = ?, updated_at = ?
    WHERE id = ?
  `).run(
    (payload.name ?? existing.name).trim(),
    (payload.description ?? existing.description).trim(),
    payload.displayOrder !== undefined ? Number(payload.displayOrder) : existing.display_order,
    payload.isActive !== undefined ? (payload.isActive ? 1 : 0) : existing.is_active,
    now,
    id,
  );
  return findCategoryById(id);
}

export function deleteCategory(id) {
  const db = getDb();
  const res = db.prepare("DELETE FROM categories WHERE id = ?").run(id);
  return res.changes > 0;
}
