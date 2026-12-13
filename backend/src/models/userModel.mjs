import { getDb } from "../config/db.mjs";

export function mapUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone || "",
    role: row.role,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function findUserByEmail(email) {
  const db = getDb();
  return db.prepare("SELECT * FROM users WHERE email = ?").get(String(email).trim().toLowerCase());
}

export function findUserById(id) {
  const db = getDb();
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

export function createUser({ id, email, passwordHash, name, phone = "", role = "USER" }) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, phone, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(id, email.trim().toLowerCase(), passwordHash, name.trim(), phone.trim(), role, now, now);
  return mapUserRow(findUserById(id));
}

export function updateUserProfile(userId, { name, phone }) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users SET name = ?, phone = ?, updated_at = ? WHERE id = ?
  `).run(name.trim(), (phone || "").trim(), now, userId);
  return mapUserRow(findUserById(userId));
}

export function updateUserPassword(userId, passwordHash) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(passwordHash, now, userId);
}

export function listCustomers() {
  const db = getDb();
  const rows = db.prepare(`
    SELECT u.id, u.email, u.name, u.phone, u.role, u.is_active, u.created_at, u.updated_at,
           COUNT(o.id) AS order_count,
           COALESCE(SUM(o.total), 0) AS total_spent,
           MAX(o.created_at) AS last_order_at
    FROM users u
    LEFT JOIN orders o ON o.user_id = u.id OR LOWER(o.customer_email) = LOWER(u.email)
    WHERE u.role = 'USER'
    GROUP BY u.id
    ORDER BY u.created_at DESC
  `).all();

  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    phone: r.phone || "",
    role: r.role,
    isActive: Boolean(r.is_active),
    orderCount: Number(r.order_count || 0),
    totalSpent: Math.round(Number(r.total_spent || 0) * 100) / 100,
    lastOrderAt: r.last_order_at || null,
    createdAt: r.created_at,
  }));
}

export function countCustomers() {
  const db = getDb();
  const row = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'USER'").get();
  return Number(row?.count || 0);
}
