import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { env } from "../config/env.mjs";
import { hashPassword } from "../utils/crypto.mjs";
import { DEFAULT_CATEGORIES, DEFAULT_PERFUMES } from "../utils/seedData.mjs";

let dbInstance = null;

function ensureColumn(db, tableName, columnName, definition) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition};`);
  }
}

export function getDb(customPath = env.dbPath) {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(path.dirname(customPath), { recursive: true });
  const db = new DatabaseSync(customPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  initSchema(db);
  seedDatabase(db);

  dbInstance = db;
  return dbInstance;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'USER' CHECK(role IN ('USER', 'ADMIN')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('USER', 'ADMIN')),
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customer_addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT 'Residence',
      full_name TEXT NOT NULL,
      line1 TEXT NOT NULL,
      line2 TEXT DEFAULT '',
      city TEXT NOT NULL,
      state TEXT DEFAULT '',
      postal_code TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'France',
      phone TEXT DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      sku TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      category TEXT NOT NULL,
      concentration TEXT NOT NULL,
      family TEXT NOT NULL,
      original_price REAL NOT NULL,
      discount_type TEXT NOT NULL DEFAULT 'none',
      discount_value REAL NOT NULL DEFAULT 0,
      sale_enabled INTEGER NOT NULL DEFAULT 0,
      sale_start TEXT,
      sale_end TEXT,
      selling_price REAL NOT NULL,
      default_size INTEGER NOT NULL,
      sizes_json TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.8,
      review_count INTEGER NOT NULL DEFAULT 0,
      popularity INTEGER NOT NULL DEFAULT 50,
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_published INTEGER NOT NULL DEFAULT 1,
      stock INTEGER NOT NULL DEFAULT 20,
      longevity TEXT NOT NULL,
      sillage TEXT NOT NULL,
      descriptor TEXT NOT NULL,
      description TEXT NOT NULL,
      notes_top TEXT NOT NULL,
      notes_middle TEXT NOT NULL,
      notes_base TEXT NOT NULL,
      model_path TEXT NOT NULL,
      model_type TEXT NOT NULL DEFAULT 'GLB',
      model_url TEXT,
      model_version INTEGER NOT NULL DEFAULT 1,
      model_config_json TEXT,
      animation_config_json TEXT,
      image_path TEXT,
      images_json TEXT NOT NULL DEFAULT '{}',
      mist_tint TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      has_removable_cap INTEGER NOT NULL DEFAULT 1,
      label_theme_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS carts (
      user_id TEXT PRIMARY KEY,
      items_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      discount_type TEXT NOT NULL DEFAULT 'percentage',
      discount_value REAL NOT NULL,
      min_order_amount REAL NOT NULL DEFAULT 0,
      max_discount_amount REAL,
      starts_at TEXT,
      expires_at TEXT,
      usage_limit INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      per_customer_limit INTEGER,
      first_order_only INTEGER NOT NULL DEFAULT 0,
      applicable_product_ids_json TEXT NOT NULL DEFAULT '[]',
      applicable_categories_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      user_id TEXT,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT DEFAULT '',
      shipping_address TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      coupon_code TEXT,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      payment_status TEXT NOT NULL DEFAULT 'paid',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coupon_redemptions (
      id TEXT PRIMARY KEY,
      coupon_id TEXT NOT NULL,
      coupon_code TEXT NOT NULL,
      order_id TEXT NOT NULL,
      user_id TEXT,
      customer_email TEXT NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'applied',
      redeemed_at TEXT NOT NULL,
      UNIQUE(coupon_id, order_id),
      FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payment_records (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'storefront_checkout',
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      status TEXT NOT NULL DEFAULT 'paid',
      transaction_ref TEXT NOT NULL,
      recorded_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      previous_status TEXT,
      next_status TEXT NOT NULL,
      changed_by_user_id TEXT,
      note TEXT DEFAULT '',
      changed_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (changed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS admin_recovery_codes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      portal TEXT NOT NULL,
      fail_count INTEGER NOT NULL DEFAULT 0,
      first_failed_at INTEGER NOT NULL,
      last_failed_at INTEGER NOT NULL,
      locked_until INTEGER
    );

    CREATE TABLE IF NOT EXISTS security_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      user_id TEXT,
      email TEXT DEFAULT '',
      ip_address TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      portal TEXT DEFAULT 'storefront',
      details_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_visibility ON products(is_active, is_published, category);
    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, customer_email);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, expires_at);
    CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON coupon_redemptions(coupon_id, customer_email, redeemed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_payment_records_order ON payment_records(order_id, recorded_at DESC);
    CREATE INDEX IF NOT EXISTS idx_order_history_order ON order_status_history(order_id, changed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_login_attempts_key ON login_attempts(email, ip_address, portal);
    CREATE INDEX IF NOT EXISTS idx_security_events_created ON security_events(created_at DESC);
  `);

  // Safe forward-compatible column additions for migrated SQLite databases
  ensureColumn(db, "users", "two_factor_enabled", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "users", "two_factor_secret_enc", "TEXT");
  ensureColumn(db, "users", "two_factor_pending_enc", "TEXT");
  ensureColumn(db, "users", "last_login_at", "TEXT");

  ensureColumn(db, "sessions", "refresh_token_hash", "TEXT");
  ensureColumn(db, "sessions", "user_agent", "TEXT DEFAULT ''");
  ensureColumn(db, "sessions", "ip_address", "TEXT DEFAULT ''");
  ensureColumn(db, "sessions", "last_active_at", "TEXT");
  db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_refresh ON sessions(refresh_token_hash);`);

  ensureColumn(db, "products", "is_published", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn(db, "products", "model_type", "TEXT NOT NULL DEFAULT 'GLB'");
  ensureColumn(db, "products", "model_url", "TEXT");
  ensureColumn(db, "products", "model_version", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn(db, "products", "model_config_json", "TEXT");
  ensureColumn(db, "products", "animation_config_json", "TEXT");
  ensureColumn(db, "products", "images_json", "TEXT NOT NULL DEFAULT '{}'");

  ensureColumn(db, "orders", "user_id", "TEXT");
  ensureColumn(db, "orders", "payment_status", "TEXT NOT NULL DEFAULT 'paid'");
  ensureColumn(db, "orders", "alternate_phone", "TEXT DEFAULT ''");
  ensureColumn(db, "orders", "delivery_instructions", "TEXT DEFAULT ''");
  ensureColumn(db, "orders", "shipping_address_json", "TEXT DEFAULT '{}'");
  ensureColumn(db, "orders", "shipping_charge", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "orders", "tax_amount", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "orders", "payment_method", "TEXT NOT NULL DEFAULT 'storefront_checkout'");
  ensureColumn(db, "orders", "transaction_ref", "TEXT DEFAULT ''");
  ensureColumn(db, "orders", "idempotency_key", "TEXT DEFAULT ''");
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_user_idempotency ON orders(user_id, idempotency_key) WHERE user_id IS NOT NULL AND idempotency_key != '';`);

  // Backfill model_url for seeded rows if missing
  db.exec(`UPDATE products SET model_url = model_path WHERE model_url IS NULL AND model_path != '';`);

  // Non-destructive backfill for pre-existing orders lacking payment_records / status history / coupon redemptions
  const currencyRow = db.prepare("SELECT value FROM store_settings WHERE key = 'currency_code'").get();
  const backfillCurrency = currencyRow?.value || "USD";
  const existingOrders = db.prepare("SELECT * FROM orders").all();
  for (const ord of existingOrders) {
    const hasHist = db.prepare("SELECT 1 FROM order_status_history WHERE order_id = ? LIMIT 1").get(ord.id);
    if (!hasHist) {
      db.prepare(`
        INSERT INTO order_status_history (id, order_id, previous_status, next_status, changed_by_user_id, note, changed_at)
        VALUES (?, ?, NULL, ?, NULL, 'Backfilled initial order state', ?)
      `).run(`osh-${crypto.randomUUID()}`, ord.id, ord.status || "pending", ord.created_at);
    }
    const hasPay = db.prepare("SELECT 1 FROM payment_records WHERE order_id = ? LIMIT 1").get(ord.id);
    if (!hasPay) {
      db.prepare(`
        INSERT INTO payment_records (id, order_id, payment_method, amount, currency, status, transaction_ref, recorded_at)
        VALUES (?, ?, 'storefront_checkout', ?, ?, ?, ?, ?)
      `).run(
        `pay-${crypto.randomUUID()}`,
        ord.id,
        Number(ord.total || 0),
        backfillCurrency,
        ord.payment_status || "paid",
        `TXN-${String(ord.order_number || ord.id).slice(0, 18)}`,
        ord.created_at,
      );
    }
    if (ord.coupon_code) {
      const couponRow = db.prepare("SELECT id FROM coupons WHERE code = ?").get(ord.coupon_code);
      if (couponRow) {
        db.prepare(`
          INSERT OR IGNORE INTO coupon_redemptions (id, coupon_id, coupon_code, order_id, user_id, customer_email, discount_amount, status, redeemed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `cr-${crypto.randomUUID()}`,
          couponRow.id,
          ord.coupon_code,
          ord.id,
          ord.user_id || null,
          ord.customer_email,
          Number(ord.discount_amount || 0),
          ord.status === "cancelled" ? "reversed" : "applied",
          ord.created_at,
        );
      }
    }
  }

  // Migrate any legacy admins rows into users with ADMIN role
  const legacyAdmins = db.prepare("SELECT * FROM admins").all();
  const upsertUser = db.prepare(`
    INSERT INTO users (id, email, password_hash, name, phone, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, '', 'ADMIN', 1, ?, ?)
    ON CONFLICT(email) DO UPDATE SET
      password_hash = excluded.password_hash,
      role = 'ADMIN',
      updated_at = excluded.updated_at
  `);
  for (const adm of legacyAdmins) {
    upsertUser.run(adm.id, adm.email.toLowerCase(), adm.password_hash, adm.name, adm.created_at, adm.created_at);
  }
}

function seedDatabase(db) {
  const now = new Date().toISOString();

  // Seed default categories
  const catCount = db.prepare("SELECT COUNT(*) AS count FROM categories").get();
  if (catCount.count === 0) {
    const insertCat = db.prepare(`
      INSERT INTO categories (id, slug, name, description, display_order, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of DEFAULT_CATEGORIES) {
      insertCat.run(c.id, c.slug, c.name, c.description, c.displayOrder, c.isActive ? 1 : 0, now, now);
    }
  }

  // Seed default products
  const prodCount = db.prepare("SELECT COUNT(*) AS count FROM products").get();
  if (prodCount.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (
        id, slug, sku, name, brand, category, concentration, family,
        original_price, discount_type, discount_value, sale_enabled, sale_start, sale_end, selling_price,
        default_size, sizes_json, rating, review_count, popularity,
        is_new_arrival, is_active, is_published, stock, longevity, sillage, descriptor, description,
        notes_top, notes_middle, notes_base,
        model_path, model_type, model_url, model_version, model_config_json, animation_config_json,
        image_path, images_json, mist_tint, accent_color, has_removable_cap, label_theme_json, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, 'none', 0, 0, NULL, NULL, ?,
        ?, ?, ?, ?, ?,
        ?, 1, 1, ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, 'GLB', ?, 1, NULL, ?,
        NULL, '{}', ?, ?, ?, ?, ?, ?
      )
    `);

    for (const p of DEFAULT_PERFUMES) {
      const sku = `MA-${p.id.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)}-${p.defaultSize}`;
      const animCfg = JSON.stringify({
        supportsCapAnimation: Boolean(p.hasRemovableCap),
        supportsSprayAnimation: true,
        capNodeName: "cap",
        nozzleNodeName: "nozzle",
        initialScale: 1,
        initialPosition: [0, 0, 0],
        initialRotation: [0, 0, 0],
      });
      insertProduct.run(
        p.id,
        p.slug,
        sku,
        p.name,
        p.brand,
        p.category,
        p.concentration,
        p.family,
        p.price,
        p.price,
        p.defaultSize,
        JSON.stringify(p.sizes),
        p.rating,
        p.reviewCount,
        p.popularity,
        p.isNewArrival ? 1 : 0,
        p.stock,
        p.longevity,
        p.sillage,
        p.descriptor,
        p.description,
        p.notes.top,
        p.notes.middle,
        p.notes.base,
        p.modelPath,
        p.modelPath,
        animCfg,
        p.mistTint,
        p.accentColor,
        p.hasRemovableCap ? 1 : 0,
        JSON.stringify(p.labelTheme),
        now,
        now,
      );
    }
  }

  // Seed default WELCOME20 coupon
  const couponCount = db.prepare("SELECT COUNT(*) AS count FROM coupons").get();
  if (couponCount.count === 0) {
    db.prepare(`
      INSERT INTO coupons (
        id, code, description, discount_type, discount_value,
        min_order_amount, max_discount_amount, starts_at, expires_at,
        usage_limit, used_count, per_customer_limit, first_order_only,
        applicable_product_ids_json, applicable_categories_json, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 0, ?, 0, '[]', '[]', 1, ?, ?)
    `).run(
      "coupon-welcome20",
      "WELCOME20",
      "Complimentary 20% private house welcome privilege",
      "percentage",
      20,
      100,
      75,
      500,
      2,
      now,
      now,
    );
  }

  const defaults = {
    store_name: "MAISON AMBRE",
    currency_code: "USD",
    currency_symbol: "$",
    low_stock_threshold: "5",
    storefront_tagline: "THE ART OF FRAGRANCE",
  };
  const upsertSetting = db.prepare(`INSERT OR IGNORE INTO store_settings (key, value) VALUES (?, ?)`);
  for (const [k, v] of Object.entries(defaults)) {
    upsertSetting.run(k, v);
  }

  // If ADMIN_PASSWORD is configured securely in the server environment, ensure the
  // configured admin account (sachin26x7@gmail.com by default) is provisioned cleanly.
  const envAdminPass = process.env.ADMIN_PASSWORD;
  if (typeof envAdminPass === "string" && envAdminPass.length >= 8) {
    const email = env.defaultAdminEmail;
    const passwordHash = hashPassword(envAdminPass);
    db.prepare(`
      INSERT INTO users (id, email, password_hash, name, phone, role, is_active, created_at, updated_at)
      VALUES (?, ?, ?, 'Maison Director', '', 'ADMIN', 1, ?, ?)
      ON CONFLICT(email) DO UPDATE SET
        password_hash = excluded.password_hash,
        role = 'ADMIN',
        is_active = 1,
        updated_at = excluded.updated_at
    `).run(`adm-${crypto.randomUUID()}`, email, passwordHash, now, now);

    // Clear any stale non-ADMIN sessions if email previously had a USER session
    const admRow = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (admRow) {
      db.prepare("DELETE FROM sessions WHERE user_id = ? AND role != 'ADMIN'").run(admRow.id);
    }
  }
}
